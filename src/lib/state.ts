import { Annotation } from "@langchain/langgraph";
import { z } from "zod";

export const FilePlanItemSchema = z.object({
  path: z.string().describe("Relative file path, e.g., src/lib/validator.ts"),
  purpose: z.string().describe("What this file implements"),
});

export const PlannerOutputSchema = z.object({
  files: z.array(FilePlanItemSchema),
});

export const GeneratedFileSchema = z.object({
  path: z.string(),
  content: z.string().describe("Complete, valid source code with zero placeholders"),
});

export const WriterOutputSchema = z.object({
  files: z.array(GeneratedFileSchema),
});

export type TargetStack = "typescript" | "java-spring" | "dotnet";

export const CodeGenAnnotation = Annotation.Root({
  requirement: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  constitutionRules: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  targetStack: Annotation<TargetStack>({
    reducer: (_, next) => next,
    default: () => "typescript",
  }),
  filePlan: Annotation<Array<z.infer<typeof FilePlanItemSchema>>>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  generatedFiles: Annotation<Record<string, string>>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  compilerErrors: Annotation<string[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  humanFeedback: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  prUrl: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  retryCount: Annotation<number>({
    reducer: (prev, next) => next ?? prev,
    default: () => 0,
  }),
  status: Annotation<"planning" | "coding" | "verifying" | "passed" | "failed" | "merged">({
    reducer: (_, next) => next,
    default: () => "planning",
  }),
});

export type CodeGenState = typeof CodeGenAnnotation.State;
