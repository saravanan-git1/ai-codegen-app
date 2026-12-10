"use client";

import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";

export interface StreamStepEvent {
  node: string;
  status: "running" | "completed" | "retrying" | "failed";
  message: string;
  timestamp: string;
}

export function StepStreamTimeline({
  steps,
  threadId,
}: {
  steps: StreamStepEvent[];
  threadId: string | null;
}) {
  if (steps.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <h3 className="text-sm font-semibold text-slate-900">
            Live Agent Execution Stream
          </h3>
        </div>
        {threadId && (
          <span className="font-mono text-xs text-slate-500">
            Thread: {threadId}
          </span>
        )}
      </div>

      <ol className="space-y-3">
        {steps.map((step, index) => (
          <li
            key={index}
            className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-sm"
          >
            <div className="mt-0.5 shrink-0">
              {step.status === "running" && (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              )}
              {step.status === "completed" && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              {step.status === "retrying" && (
                <RefreshCw className="h-4 w-4 text-amber-600" />
              )}
              {step.status === "failed" && (
                <XCircle className="h-4 w-4 text-red-600" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wide text-slate-700">
                  {step.node}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {step.timestamp}
                </span>
              </div>
              <p className="mt-0.5 text-slate-700">{step.message}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
