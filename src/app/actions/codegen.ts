"use server";

import { codeGenApp } from "@/lib/orchestrator";
import { deleteCheckpointThread, ensureCheckpointerReady } from "@/lib/checkpointer";
import { buildReviewPayload, ThreadReviewPayload } from "@/lib/review-builder";

export type { FileDiffItem, ThreadReviewPayload } from "@/lib/review-builder";

export async function loadThreadAction(threadId: string): Promise<ThreadReviewPayload> {
  await ensureCheckpointerReady();
  return buildReviewPayload(threadId);
}

export async function approveThreadAction(
  threadId: string
): Promise<ThreadReviewPayload> {
  const config = { configurable: { thread_id: threadId } };
  await codeGenApp.invoke(null, config);
  return buildReviewPayload(threadId);
}

export async function rejectThreadAction(threadId: string): Promise<void> {
  await deleteCheckpointThread(threadId);
}
