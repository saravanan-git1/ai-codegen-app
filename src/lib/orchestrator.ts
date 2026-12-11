import * as path from "node:path";
import { StateGraph, START, END } from "@langchain/langgraph";
import {
  CodeGenAnnotation,
  CodeGenState,
  PlannerOutputSchema,
  WriterOutputSchema,
} from "./state";
import { verifyInDockerSandbox } from "./docker-sandbox";
import { createPullRequest } from "./git-pr";
import { checkpointer } from "./checkpointer";
import { resolveChatModel } from "./llm-provider";

const MAX_RETRIES = 3;
const BASE_REPO_PATH =
  process.env.BASE_REPO_PATH?.trim() || path.join(process.cwd(), "sample-java-repo");

async function plannerNode(state: CodeGenState): Promise<Partial<CodeGenState>> {
  const { model } = resolveChatModel();
  const structuredLlm = model.withStructuredOutput(PlannerOutputSchema);

  const plan = await structuredLlm.invoke([
    {
      role: "system",
      content: `You are a Principal Software Architect targeting ${state.targetStack}. Break down the requirement into source and unit test files strictly following these rules:\n${state.constitutionRules}`,
    },
    { role: "user", content: `Requirement: ${state.requirement}` },
  ]);

  return { filePlan: plan.files, status: "coding" };
}

async function writerNode(state: CodeGenState): Promise<Partial<CodeGenState>> {
  const { model } = resolveChatModel();
  const structuredLlm = model.withStructuredOutput(WriterOutputSchema);
  const hasHumanFeedback = state.humanFeedback.trim().length > 0;
  const isRetry = state.compilerErrors.length > 0 || hasHumanFeedback;

  let prompt = `Implement every file in this plan:\n${JSON.stringify(state.filePlan, null, 2)}\n\nRequirement: ${state.requirement}`;

  if (hasHumanFeedback) {
    prompt = `Apply these human code review changes to the existing files:\n${state.humanFeedback}\n\nCurrent Files:\n${JSON.stringify(state.generatedFiles, null, 2)}`;
  } else if (state.compilerErrors.length > 0) {
    prompt = `Fix the compiler and test errors in the generated files below.\nErrors:\n${state.compilerErrors.join("\n\n")}\n\nCurrent Files:\n${JSON.stringify(state.generatedFiles, null, 2)}`;
  }

  const output = await structuredLlm.invoke([
    {
      role: "system",
      content: `You are a Senior Engineer targeting ${state.targetStack}. Output complete, production-grade code with full unit tests and zero placeholders. Follow these rules:\n${state.constitutionRules}`,
    },
    { role: "user", content: prompt },
  ]);

  const fileMap: Record<string, string> = {};
  for (const file of output.files) {
    fileMap[file.path] = file.content;
  }

  return {
    generatedFiles: fileMap,
    humanFeedback: "",
    retryCount: hasHumanFeedback ? 0 : isRetry ? state.retryCount + 1 : 0,
    status: "verifying",
  };
}

async function verifierNode(state: CodeGenState): Promise<Partial<CodeGenState>> {
  const result = await verifyInDockerSandbox(
    state.generatedFiles,
    BASE_REPO_PATH,
    state.targetStack
  );

  if (result.success) {
    return { compilerErrors: [], status: "passed" };
  }

  return {
    compilerErrors: result.errors,
    status: state.retryCount >= MAX_RETRIES ? "failed" : "coding",
  };
}

async function humanReviewNode(): Promise<Partial<CodeGenState>> {
  return {};
}

async function commitFilesNode(state: CodeGenState): Promise<Partial<CodeGenState>> {
  const prUrl = await createPullRequest({
    repoPath: BASE_REPO_PATH,
    baseBranch: "main",
    featureBranch: `ai-codegen/${Date.now()}`,
    title: `feat(ai): ${state.requirement.slice(0, 60)}`,
    description: `Automated code generation verified in Docker sandbox (${state.targetStack}).\n\n**Requirement:**\n${state.requirement}`,
    files: state.generatedFiles,
    provider: (process.env.GIT_PROVIDER as "github" | "bitbucket") || "github",
  });

  return { status: "merged", prUrl };
}

const workflow = new StateGraph(CodeGenAnnotation)
  .addNode("planner", plannerNode)
  .addNode("writer", writerNode)
  .addNode("verifier", verifierNode)
  .addNode("humanReview", humanReviewNode)
  .addNode("commit", commitFilesNode)
  .addEdge(START, "planner")
  .addEdge("planner", "writer")
  .addEdge("writer", "verifier")
  .addConditionalEdges(
    "verifier",
    (state) => {
      if (state.status === "passed") return "humanReview";
      if (state.retryCount >= MAX_RETRIES) return END;
      return "writer";
    },
    { writer: "writer", humanReview: "humanReview", [END]: END }
  )
  .addConditionalEdges(
    "humanReview",
    (state) => (state.humanFeedback.trim().length > 0 ? "writer" : "commit"),
    { writer: "writer", commit: "commit" }
  )
  .addEdge("commit", END);

export const codeGenApp = workflow.compile({
  checkpointer,
  interruptBefore: ["humanReview"],
});
