"use client";

import { useState, useTransition } from "react";
import { Play, Loader2, RotateCcw, FolderGit2, Database, Cpu } from "lucide-react";
import {
  ThreadReviewPayload,
  loadThreadAction,
} from "@/app/actions/codegen";
import { StorageMode } from "@/lib/checkpointer";
import { TargetStack } from "@/lib/state";
import { CodeReviewPanel } from "./CodeReviewPanel";
import {
  StepStreamTimeline,
  StreamStepEvent,
} from "./StepStreamTimeline";

const DEFAULT_RULES =
  "Enforce strict TypeScript mode (no 'any'). Validate all external inputs with Zod. Every new module must include a comprehensive Vitest unit test file.";

export function CodeGenWorkspace({ storageMode }: { storageMode: StorageMode }) {
  const [requirement, setRequirement] = useState("");
  const [constitutionRules, setConstitutionRules] = useState(DEFAULT_RULES);
  const [targetStack, setTargetStack] = useState<TargetStack>("typescript");
  const [resumeThreadId, setResumeThreadId] = useState("");

  const [activeReview, setActiveReview] = useState<ThreadReviewPayload | null>(null);
  const [streamSteps, setStreamSteps] = useState<StreamStepEvent[]>([]);
  const [streamThreadId, setStreamThreadId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isLoadingThread, startLoadTransition] = useTransition();

  const consumeSseStream = async (payload: Record<string, unknown>) => {
    setError(null);
    setIsStreaming(true);
    setStreamSteps([]);

    try {
      const response = await fetch("/api/codegen/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Streaming request failed with status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          const lines = rawEvent.split("\n");
          let eventType = "message";
          let dataLine = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) eventType = line.slice(7).trim();
            if (line.startsWith("data: ")) dataLine = line.slice(6).trim();
          }

          if (!dataLine) continue;
          const parsed = JSON.parse(dataLine);

          if (eventType === "init") {
            setStreamThreadId(parsed.threadId);
          } else if (eventType === "step") {
            setStreamSteps((prev) => {
              const updated = prev.map((item) =>
                item.status === "running"
                  ? { ...item, status: "completed" as const }
                  : item
              );
              return [
                ...updated,
                {
                  node: parsed.node,
                  status: parsed.status,
                  message: parsed.message,
                  timestamp: new Date().toLocaleTimeString(),
                },
              ];
            });
          } else if (eventType === "complete") {
            setActiveReview(parsed as ThreadReviewPayload);
          } else if (eventType === "error") {
            setError(parsed.message || "Agent execution error.");
          }
        }
      }
    } catch (err: any) {
      setError(err.message || "Failed to stream execution.");
    } finally {
      setIsStreaming(false);
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requirement.trim()) return;
    setActiveReview(null);
    await consumeSseStream({
      mode: "start",
      requirement,
      constitutionRules,
      targetStack,
    });
  };

  const handleRevisionStream = async (threadId: string, feedback: string) => {
    await consumeSseStream({
      mode: "revise",
      threadId,
      feedback,
    });
  };

  const handleResume = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resumeThreadId.trim()) return;
    setError(null);
    setStreamSteps([]);

    startLoadTransition(async () => {
      try {
        const result = await loadThreadAction(resumeThreadId.trim());
        setActiveReview(result);
      } catch (err: any) {
        setError(err.message || "Could not load thread from checkpoint store.");
      }
    });
  };

  const handleReset = () => {
    setActiveReview(null);
    setStreamSteps([]);
    setStreamThreadId(null);
    setError(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Top Navbar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Agentic Code Generator
            </h1>
            {storageMode === "postgres" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-medium text-emerald-800">
                <Database className="h-3.5 w-3.5" />
                PostgreSQL Persistent Mode
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-800">
                <Cpu className="h-3.5 w-3.5" />
                Local Memory Mode (No DB Required)
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Live SSE Stream • Plan → Write → Docker Sandbox → Diff Review → Pull Request
          </p>
        </div>

        {(activeReview || streamSteps.length > 0) && !isStreaming && (
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" />
            New Generation Run
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Real-Time Node Progress Stream */}
      <StepStreamTimeline steps={streamSteps} threadId={streamThreadId} />

      {/* Generator Launcher OR Active Review Panel */}
      {!activeReview && !isStreaming ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleStart}
            className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
          >
            <div>
              <label className="block text-sm font-semibold text-slate-800">
                Target Runtime & Sandbox Verifier
              </label>
              <select
                value={targetStack}
                onChange={(e) => setTargetStack(e.target.value as TargetStack)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="typescript">TypeScript / Next.js (tsc + Vitest)</option>
                <option value="java-spring">Java 21 / Spring Boot (Maven JUnit)</option>
                <option value="dotnet">.NET 10 (dotnet test / xUnit)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800">
                Feature Requirement
              </label>
              <textarea
                rows={4}
                required
                value={requirement}
                onChange={(e) => setRequirement(e.target.value)}
                placeholder="e.g., Create a Zod-validated invoice parser in src/lib/invoiceParser.ts with full Vitest unit tests."
                className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800">
                Project Constitution / Guardrails
              </label>
              <textarea
                rows={3}
                value={constitutionRules}
                onChange={(e) => setConstitutionRules(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isStreaming || !requirement.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isStreaming ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Streaming Agent Progress...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Generate & Verify Code
                </>
              )}
            </button>
          </form>

          {/* Resume Saved Checkpoint Card */}
          <form
            onSubmit={handleResume}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900">
                <FolderGit2 className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold">Resume Saved Thread</h2>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                {storageMode === "postgres"
                  ? "Checkpoints are persisted in PostgreSQL across server restarts."
                  : "Running in Local Memory Mode (checkpoints persist until server restart)."}{" "}
                Paste any <code className="font-mono text-slate-700">thread_id</code> to
                reload pending diffs.
              </p>
              <input
                type="text"
                value={resumeThreadId}
                onChange={(e) => setResumeThreadId(e.target.value)}
                placeholder="Paste thread UUID..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={isLoadingThread || !resumeThreadId.trim()}
              className="mt-6 w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              {isLoadingThread ? "Loading..." : "Load Checkpoint"}
            </button>
          </form>
        </div>
      ) : activeReview ? (
        <CodeReviewPanel
          review={activeReview}
          onUpdateReview={setActiveReview}
          onRequestRevisionStream={handleRevisionStream}
          isStreamingRevision={isStreaming}
          onReset={handleReset}
        />
      ) : null}
    </div>
  );
}
