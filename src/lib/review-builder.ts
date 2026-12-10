import * as fs from "node:fs/promises";
import * as path from "node:path";
import { createTwoFilesPatch } from "diff";
import { codeGenApp } from "./orchestrator";
import { TargetStack } from "./state";

const BASE_REPO_PATH =
  process.env.BASE_REPO_PATH?.trim() || path.join(process.cwd(), "sample-target-repo");

export interface FileDiffItem {
  filePath: string;
  isNewFile: boolean;
  patch: string;
}

export interface ThreadReviewPayload {
  threadId: string;
  requirement: string;
  targetStack: TargetStack;
  status: string;
  awaitingApproval: boolean;
  compilerErrors: string[];
  prUrl: string;
  diffs: FileDiffItem[];
}

export async function buildReviewPayload(threadId: string): Promise<ThreadReviewPayload> {
  const config = { configurable: { thread_id: threadId } };
  const snapshot = await codeGenApp.getState(config);

  if (!snapshot || !snapshot.values || Object.keys(snapshot.values).length === 0) {
    throw new Error(`No checkpoint found for thread: ${threadId}`);
  }

  const generatedFiles: Record<string, string> = snapshot.values.generatedFiles || {};
  const diffs: FileDiffItem[] = [];

  for (const [relPath, newContent] of Object.entries(generatedFiles)) {
    const fullPath = path.join(BASE_REPO_PATH, relPath);
    let oldContent = "";
    let isNewFile = false;

    try {
      oldContent = await fs.readFile(fullPath, "utf-8");
    } catch {
      isNewFile = true;
    }

    const patch = createTwoFilesPatch(
      relPath,
      relPath,
      oldContent,
      newContent,
      "Original",
      "Generated"
    );

    diffs.push({ filePath: relPath, isNewFile, patch });
  }

  return {
    threadId,
    requirement: snapshot.values.requirement || "",
    targetStack: snapshot.values.targetStack || "typescript",
    status: snapshot.values.status || "unknown",
    awaitingApproval: snapshot.next.includes("humanReview"),
    compilerErrors: snapshot.values.compilerErrors || [],
    prUrl: snapshot.values.prUrl || "",
    diffs,
  };
}
