import * as fs from "node:fs/promises";
import * as path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface PullRequestOptions {
  repoPath: string;
  baseBranch: string;
  featureBranch: string;
  title: string;
  description: string;
  files: Record<string, string>;
  provider: "github" | "bitbucket";
}

async function runGit(args: string[], cwd: string) {
  return execFileAsync("git", args, { cwd });
}

export async function createPullRequest(opts: PullRequestOptions): Promise<string> {
  await runGit(["fetch", "origin", opts.baseBranch], opts.repoPath);
  await runGit(["checkout", "-B", opts.featureBranch, `origin/${opts.baseBranch}`], opts.repoPath);

  for (const [relPath, content] of Object.entries(opts.files)) {
    const fullPath = path.join(opts.repoPath, relPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, "utf-8");
  }

  await runGit(["add", "."], opts.repoPath);
  await runGit(["commit", "-m", opts.title], opts.repoPath);
  await runGit(["push", "-u", "origin", opts.featureBranch, "--force"], opts.repoPath);

  if (opts.provider === "github") {
    const res = await fetch(
      `https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/pulls`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: opts.title,
          body: opts.description,
          head: opts.featureBranch,
          base: opts.baseBranch,
        }),
      }
    );

    if (!res.ok) throw new Error(`GitHub PR failed: ${await res.text()}`);
    const data = (await res.json()) as { html_url: string };
    return data.html_url;
  }

  const res = await fetch(
    `https://api.bitbucket.org/2.0/repositories/${process.env.BITBUCKET_WORKSPACE}/${process.env.BITBUCKET_REPO_SLUG}/pullrequests`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.BITBUCKET_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: opts.title,
        description: opts.description,
        source: { branch: { name: opts.featureBranch } },
        destination: { branch: { name: opts.baseBranch } },
        close_source_branch: true,
      }),
    }
  );

  if (!res.ok) throw new Error(`Bitbucket PR failed: ${await res.text()}`);
  const data = (await res.json()) as { links: { html: { href: string } } };
  return data.links.html.href;
}
