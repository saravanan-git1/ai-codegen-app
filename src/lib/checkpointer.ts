import { MemorySaver } from "@langchain/langgraph";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { Pool } from "pg";

export type StorageMode = "postgres" | "memory";

const connectionString = process.env.DATABASE_URL?.trim();
const forceMemory = process.env.USE_LOCAL_MEMORY === "true";

// Preserve the in-memory saver across Next.js dev hot-reloads
const globalForCheckpointer = globalThis as unknown as {
  __localMemorySaver?: MemorySaver;
  __pgPool?: Pool;
  __pgSaver?: PostgresSaver;
  __pgInitialized?: boolean;
};

export function getStorageMode(): StorageMode {
  if (forceMemory || !connectionString) {
    return "memory";
  }
  return "postgres";
}

function createCheckpointer() {
  if (getStorageMode() === "memory") {
    if (!globalForCheckpointer.__localMemorySaver) {
      globalForCheckpointer.__localMemorySaver = new MemorySaver();
    }
    return globalForCheckpointer.__localMemorySaver;
  }

  if (!globalForCheckpointer.__pgPool) {
    globalForCheckpointer.__pgPool = new Pool({ connectionString, max: 10 });
  }
  if (!globalForCheckpointer.__pgSaver) {
    globalForCheckpointer.__pgSaver = new PostgresSaver(
      globalForCheckpointer.__pgPool,
      undefined,
      { schema: "langgraph" }
    );
  }
  return globalForCheckpointer.__pgSaver;
}

export const checkpointer = createCheckpointer();

export async function ensureCheckpointerReady(): Promise<void> {
  if (getStorageMode() === "memory") {
    return;
  }
  if (globalForCheckpointer.__pgInitialized) {
    return;
  }
  await globalForCheckpointer.__pgPool!.query("CREATE SCHEMA IF NOT EXISTS langgraph;");
  await (checkpointer as PostgresSaver).setup();
  globalForCheckpointer.__pgInitialized = true;
}

export async function deleteCheckpointThread(threadId: string): Promise<void> {
  if (getStorageMode() === "postgres") {
    await (checkpointer as PostgresSaver).deleteThread(threadId);
    return;
  }
  // MemorySaver stores checkpoints in-memory keyed by thread_id
  const mem = checkpointer as unknown as { storage?: Record<string, unknown> };
  if (mem.storage && threadId in mem.storage) {
    delete mem.storage[threadId];
  }
}
