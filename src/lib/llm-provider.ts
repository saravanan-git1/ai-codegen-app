import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatGroq } from "@langchain/groq";
import { ChatOllama } from "@langchain/ollama";

export interface ActiveProviderInfo {
  provider: string;
  modelName: string;
  model: BaseChatModel;
}

export function resolveChatModel(): ActiveProviderInfo {
  if (process.env.USE_OLLAMA?.trim() === "true") {
    const modelName = process.env.OLLAMA_MODEL?.trim() || "qwen2.5-coder:14b";
    return {
      provider: "Ollama (Local)",
      modelName,
      model: new ChatOllama({
        model: modelName,
        baseUrl: process.env.OLLAMA_BASE_URL?.trim() || "http://localhost:11434",
        temperature: 0,
      }),
    };
  }

  if (process.env.AZURE_OPENAI_API_KEY?.trim()) {
    const deployment = process.env.AZURE_OPENAI_API_DEPLOYMENT_NAME?.trim() || "gpt-4o";
    return {
      provider: "Azure OpenAI",
      modelName: deployment,
      model: new AzureChatOpenAI({
        azureOpenAIApiDeploymentName: deployment,
        azureOpenAIApiVersion: process.env.AZURE_OPENAI_API_VERSION?.trim() || "2024-10-21",
        temperature: 0,
      }),
    };
  }

  if (process.env.OPENAI_API_KEY?.trim()) {
    const modelName = process.env.OPENAI_MODEL?.trim() || "gpt-4o";
    return {
      provider: "OpenAI",
      modelName,
      model: new ChatOpenAI({
        model: modelName,
        temperature: 0,
      }),
    };
  }

  if (process.env.GOOGLE_API_KEY?.trim()) {
    const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-pro";
    return {
      provider: "Google Gemini",
      modelName,
      model: new ChatGoogleGenerativeAI({
        model: modelName,
        temperature: 0,
      }),
    };
  }

  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    const modelName = process.env.ANTHROPIC_MODEL?.trim() || "claude-3-7-sonnet-latest";
    return {
      provider: "Anthropic Claude",
      modelName,
      model: new ChatAnthropic({
        model: modelName,
        temperature: 0,
      }),
    };
  }

  if (process.env.GROQ_API_KEY?.trim()) {
    const modelName = process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
    return {
      provider: "Groq",
      modelName,
      model: new ChatGroq({
        model: modelName,
        temperature: 0,
      }),
    };
  }

  throw new Error(
    "No LLM API key found in .env.local. Set OPENAI_API_KEY, GOOGLE_API_KEY, ANTHROPIC_API_KEY, GROQ_API_KEY, AZURE_OPENAI_API_KEY, or set USE_OLLAMA=true."
  );
}