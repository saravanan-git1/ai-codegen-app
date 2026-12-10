"use client";

import { useState, useTransition } from "react";
import {
  Check,
  X,
  MessageSquarePlus,
  Send,
  FileCode,
  FilePlus,
  Loader2,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import {
  ThreadReviewPayload,
  approveThreadAction,
  rejectThreadAction,
} from "@/app/actions/codegen";

export function CodeReviewPanel({
  review,
  onUpdateReview,
  onRequestRevisionStream,
  isStreamingRevision,
  onReset,
}: {
  review: ThreadReviewPayload;
  onUpdateReview: (updated: ThreadReviewPayload) => void;
  onRequestRevisionStream: (threadId: string, feedback: string) => Promise<void>;
  isStreamingRevision: boolean;
  onReset: () => void;
}) {
  const [selectedFile, setSelectedFile] = useState<string>(
    review.diffs[0]?.filePath ?? ""
  );
  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [reviewComment, setReviewComment] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const busy = isPending || isStreamingRevision;
  const activeDiff =
    review.diffs.find((d) => d.filePath === selectedFile) ?? review.diffs[0];

  const handleApprove = () => {
    setActionError(null);
    startTransition(async () => {
      try {
        const updated = await approveThreadAction(review.threadId);
        onUpdateReview(updated);
      } catch (err: any) {
        setActionError(err?.message || "Failed to create Pull Request.");
      }
    });
  };

  const handleReject = () => {
    setActionError(null);
    startTransition(async () => {
      await rejectThreadAction(review.threadId);
      onReset();
    });
  };

  const handleRequestChanges = async () => {
    if (!reviewComment.trim()) return;
    const comment = reviewComment;
    setShowFeedbackBox(false);
    setReviewComment("");
    await onRequestRevisionStream(review.threadId, comment);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                review.status === "merged"
                  ? "bg-emerald-100 text-emerald-800"
                  : review.status === "failed"
                  ? "bg-red-100 text-red-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {review.awaitingApproval ? "Verified • Awaiting Approval" : review.status}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
              {review.targetStack}
            </span>
            <span className="font-mono text-xs text-slate-400">
              {review.threadId}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-semibold text-slate-900">
            {review.requirement}
          </h2>
        </div>

        {review.awaitingApproval && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleReject}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
              Reject
            </button>
            <button
              onClick={() => setShowFeedbackBox((prev) => !prev)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <MessageSquarePlus className="h-4 w-4" />
              Request Changes
            </button>
            <button
              onClick={handleApprove}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Approve & Open PR
            </button>
          </div>
        )}
      </div>

      {actionError && (
        <div className="border-b border-red-200 bg-red-50 px-6 py-3 text-sm text-red-800">
          {actionError}
        </div>
      )}

      {/* Pull Request Banner */}
      {review.prUrl && (
        <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-6 py-3 text-sm text-emerald-900">
          <span className="font-medium">Pull Request created successfully!</span>
          <a
            href={review.prUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            View Pull Request <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      )}

      {/* Compiler Errors Banner */}
      {review.compilerErrors.length > 0 && (
        <div className="border-b border-red-200 bg-red-50 p-4 text-xs text-red-900">
          <div className="mb-1 flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Sandbox Verification Errors
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap font-mono">
            {review.compilerErrors.join("\n\n")}
          </pre>
        </div>
      )}

      {/* Request Changes Feedback Drawer */}
      {showFeedbackBox && review.awaitingApproval && (
        <div className="border-b border-slate-200 bg-amber-50/60 p-6">
          <label className="block text-sm font-medium text-slate-800">
            Review Comments (streamed live back to Writer + Docker Sandbox)
          </label>
          <textarea
            rows={3}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Describe requested changes, edge cases, or refactoring notes..."
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              onClick={() => setShowFeedbackBox(false)}
              disabled={busy}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-200/60"
            >
              Cancel
            </button>
            <button
              onClick={handleRequestChanges}
              disabled={busy || !reviewComment.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Submit & Stream Revision
            </button>
          </div>
        </div>
      )}

      {/* Split Diff Viewer */}
      <div className="grid grid-cols-1 md:grid-cols-4">
        <aside className="border-r border-slate-200 bg-slate-50/70 p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Generated Files ({review.diffs.length})
          </p>
          <ul className="space-y-1">
            {review.diffs.map((file) => (
              <li key={file.filePath}>
                <button
                  onClick={() => setSelectedFile(file.filePath)}
                  className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left font-mono text-xs transition ${
                    activeDiff?.filePath === file.filePath
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  {file.isNewFile ? (
                    <FilePlus className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  ) : (
                    <FileCode className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                  )}
                  <span className="truncate">{file.filePath}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div className="overflow-x-auto bg-slate-950 p-4 md:col-span-3">
          {activeDiff ? (
            <pre className="font-mono text-xs leading-relaxed">
              {activeDiff.patch.split("\n").map((line, idx) => {
                let lineStyle = "text-slate-300";
                if (line.startsWith("+") && !line.startsWith("+++")) {
                  lineStyle = "bg-emerald-950/70 text-emerald-300";
                } else if (line.startsWith("-") && !line.startsWith("---")) {
                  lineStyle = "bg-red-950/70 text-red-300";
                } else if (line.startsWith("@@")) {
                  lineStyle = "text-sky-400";
                }
                return (
                  <div key={idx} className={`px-2 py-0.5 ${lineStyle}`}>
                    {line || " "}
                  </div>
                );
              })}
            </pre>
          ) : (
            <p className="text-sm text-slate-400">No file diff available.</p>
          )}
        </div>
      </div>
    </div>
  );
}
