import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { TargetStack } from "./state";

const execFileAsync = promisify(execFile);

export interface VerificationResult {
  success: boolean;
  errors: string[];
}

const STACK_CONFIG: Record<TargetStack, { image: string; command: string }> = {
  typescript: {
    image: "node:22-alpine",
    command: "npx tsc --noEmit --strict && npx vitest run",
  },
  "java-spring": {
    image: "maven:3.9-eclipse-temurin-21",
    command: "mvn test -o -B",
  },
  dotnet: {
    image: "mcr.microsoft.com/dotnet/sdk:10.0",
    command: "dotnet test --nologo",
  },
};

export async function verifyInDockerSandbox(
  files: Record<string, string>,
  baseRepoPath: string,
  stack: TargetStack
): Promise<VerificationResult> {
  const sandboxDir = await fs.mkdtemp(path.join(os.tmpdir(), "docker-sandbox-"));
  const errors: string[] = [];
  const config = STACK_CONFIG[stack];

  try {
    await fs.cp(baseRepoPath, sandboxDir, {
      recursive: true,
      filter: (src) =>
        !src.includes(".git") && !src.includes("target") && !src.includes("bin"),
    });

    for (const [relPath, content] of Object.entries(files)) {
      const fullPath = path.join(sandboxDir, relPath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content, "utf-8");
    }

    const volumeArgs: string[] = ["-v", `${sandboxDir}:/workspace`];

    if (stack === "java-spring") {
      const m2Cache = path.join(os.homedir(), ".m2");
      await fs.mkdir(m2Cache, { recursive: true });
      volumeArgs.push("-v", `${m2Cache}:/root/.m2`);
    }

    const dockerArgs = [
      "run",
      "--rm",
      "--network",
      "none",
      "--memory",
      "2g",
      "--cpus",
      "2",
      ...volumeArgs,
      "-w",
      "/workspace",
      config.image,
      "sh",
      "-c",
      config.command,
    ];

    try {
      await execFileAsync("docker", dockerArgs, { timeout: 120_000 });
    } catch (err: any) {
      errors.push(
        `[${stack.toUpperCase()} Verification Error]:\n${err.stdout || err.stderr || err.message}`
      );
    }

    return { success: errors.length === 0, errors };
  } finally {
    await fs.rm(sandboxDir, { recursive: true, force: true });
  }
}
