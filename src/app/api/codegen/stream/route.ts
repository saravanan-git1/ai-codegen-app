import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { codeGenApp } from "@/lib/orchestrator";
import { ensureCheckpointerReady } from "@/lib/checkpointer";
import { buildReviewPayload } from "@/lib/review-builder";
import { TargetStack } from "@/lib/state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface StreamRequestBody {
  mode: "start" | "revise";
  threadId?: string;
  requirement?: string;
  constitutionRules?: string;
  targetStack?: TargetStack;
  feedback?: string;
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as StreamRequestBody;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        await ensureCheckpointerReady();

        const threadId =
          body.mode === "revise" && body.threadId
            ? body.threadId
            : crypto.randomUUID();

        const config = { configurable: { thread_id: threadId } };
        sendEvent("init", { threadId, mode: body.mode });

        let graphInput: Record<string, unknown> | null = null;

        if (body.mode === "start") {
          graphInput = {
            requirement: body.requirement || "",
            constitutionRules: body.constitutionRules || "",
            targetStack: body.targetStack || "typescript",
          };
          sendEvent("step", {
            node: "planner",
            status: "running",
            message: "Architecting file plan from requirement...",
          });
        } else if (body.mode === "revise") {
          await codeGenApp.updateState(config, {
            humanFeedback: (body.feedback || "").trim(),
            status: "coding",
          });
          sendEvent("step", {
            node: "writer",
            status: "running",
            message: "Applying human code review feedback...",
          });
        }

        const eventStream = await codeGenApp.stream(graphInput, {
          ...config,
          streamMode: "updates",
        });

        for await (const chunk of eventStream) {
          const entries = Object.entries(chunk);
          for (const [nodeName, nodeOutput] of entries) {
            const stateSlice = nodeOutput as Record<string, any>;

            if (nodeName === "planner") {
              const plannedCount = Array.isArray(stateSlice.filePlan)
                ? stateSlice.filePlan.length
                : 0;
              sendEvent("step", {
                node: "planner",
                status: "completed",
                message: `Planned ${plannedCount} file(s). Starting code generation...`,
                files: stateSlice.filePlan,
              });
              sendEvent("step", {
                node: "writer",
                status: "running",
                message: "Writing source code & unit tests...",
              });
            } else if (nodeName === "writer") {
              const fileKeys = stateSlice.generatedFiles
                ? Object.keys(stateSlice.generatedFiles)
                : [];
              sendEvent("step", {
                node: "writer",
                status: "completed",
                message: `Generated ${fileKeys.length} file(s). Launching Docker sandbox...`,
              });
              sendEvent("step", {
                node: "verifier",
                status: "running",
                message: "Running compiler & unit tests inside isolated Docker container...",
              });
            } else if (nodeName === "verifier") {
              if (stateSlice.status === "passed") {
                sendEvent("step", {
                  node: "verifier",
                  status: "completed",
                  message: "Sandbox verification passed! Ready for diff review.",
                });
              } else if (stateSlice.status === "coding") {
                sendEvent("step", {
                  node: "verifier",
                  status: "retrying",
                  message: `Verification failed (Attempt ${stateSlice.retryCount}). Routing errors back to Writer...`,
                  errors: stateSlice.compilerErrors,
                });
                sendEvent("step", {
                  node: "writer",
                  status: "running",
                  message: "Self-healing code based on sandbox compiler errors...",
                });
              } else {
                sendEvent("step", {
                  node: "verifier",
                  status: "failed",
                  message: "Max retries reached with verification errors.",
                  errors: stateSlice.compilerErrors,
                });
              }
            }
          }
        }

        const reviewPayload = await buildReviewPayload(threadId);
        sendEvent("complete", reviewPayload);
      } catch (err: any) {
        sendEvent("error", {
          message: err?.message || "Unexpected streaming error occurred.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
