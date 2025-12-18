import { Langfuse } from "langfuse";

let cachedClient: Langfuse | null | undefined;

type ChatMessage = {
  role: string;
  content: string;
};

export function getLangfuseClient(): Langfuse | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }

  const secretKey = process.env.LANGFUSE_SECRET_KEY;
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY;
  const baseUrl = process.env.LANGFUSE_BASE_URL;

  if (!secretKey || !publicKey) {
    cachedClient = null;
    return cachedClient;
  }

  try {
    cachedClient = new Langfuse({
      secretKey,
      publicKey,
      baseUrl
    });
  } catch {
    cachedClient = null;
  }

  return cachedClient;
}

export function traceOrchestratorTurn(params: {
  messages: ChatMessage[];
  lastUserMessage: string | undefined;
  reply: string;
}) {
  const client = getLangfuseClient();
  if (!client) return;

  try {
    const trace = client.trace({
      name: "chatbot_conversation",
      input: params.messages,
      metadata: {
        source: "orchestrator"
      }
    });

    if (trace && typeof trace.generation === "function") {
      trace.generation({
        name: "orchestrator_turn",
        input: params.lastUserMessage,
        output: params.reply
      });
    }
  } catch {
    // Swallow Langfuse errors so tracing never breaks the app
  }
}

export function traceToolCall(params: {
  toolName: string;
  input: unknown;
  output?: unknown;
  error?: string;
}) {
  const client = getLangfuseClient();
  if (!client) return;

  try {
    const trace = client.trace({
      name: `tool_call_${params.toolName}`,
      input: params.input,
      metadata: {
        source: "tool",
        toolName: params.toolName,
        success: !params.error
      }
    });

    if (trace && typeof trace.generation === "function") {
      trace.generation({
        name: params.toolName,
        input: params.input,
        output: params.error ? undefined : params.output,
        metadata: params.error
          ? { error: params.error }
          : { error: null }
      });
    }
  } catch {
    // Never let tracing failures impact tool execution
  }
}
