import { ChatOpenAI } from "@langchain/openai";
import type {
  BaseChatModel,
  BaseChatModelCallOptions
} from "@langchain/core/language_models/chat_models";
import type { AIMessageChunk } from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import type { OpenAI as OpenAIClient } from "openai";

function resolveApiKey(): string | undefined {
  return process.env.OPENROUTER_API_KEY;
}

function resolveBaseUrl(): string | undefined {
  return process.env.OPENROUTER_BASE_URL || undefined;
}

type ToolsCapableChatModel = BaseChatModel<
  BaseChatModelCallOptions & {
    tools?:
      | StructuredToolInterface[]
      | OpenAIClient.ChatCompletionTool[]
      | any[];
  },
  AIMessageChunk
>;

export function createChatModel(): ToolsCapableChatModel {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    // eslint-disable-next-line no-console
    console.warn(
      "No API key found. Set OPENROUTER_API_KEY to enable LLM calls."
    );
  }

  const baseUrl = resolveBaseUrl();

  const primaryModel = process.env.PRIMARY_MODEL || "gpt-4.1-mini";
  const fallbackModel = process.env.FALLBACK_MODEL || "gpt-4o-mini";

  const configuration = baseUrl ? { basePath: baseUrl } : undefined;

  const primary = new ChatOpenAI({
    model: primaryModel,
    temperature: 0.2,
    apiKey,
    ...(configuration ? { configuration } : {})
  });

  const fallback = new ChatOpenAI({
    model: fallbackModel,
    temperature: 0.2,
    apiKey,
    ...(configuration ? { configuration } : {})
  });

  // Use LangChain's built-in fallback support
  return primary.withFallbacks([fallback]) as unknown as ToolsCapableChatModel;
}

export function createEvalModel() {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    // eslint-disable-next-line no-console
    console.warn(
      "No API key found. Set OPENROUTER_API_KEY to enable evaluation calls."
    );
  }

  const baseUrl = resolveBaseUrl();

  const evalModel =
    process.env.EVAL_MODEL || process.env.FALLBACK_MODEL || "gpt-4o-mini";

  const configuration = baseUrl ? { basePath: baseUrl } : undefined;

  return new ChatOpenAI({
    model: evalModel,
    temperature: 0,
    apiKey,
    ...(configuration ? { configuration } : {})
  });
}
