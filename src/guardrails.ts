import { z } from "zod";
import { traceToolCall } from "./observability/langfuse";

const sensitivePattern =
  /(password|ssn|social security|credit card|card number|cvv)/i;

export function sanitizeUserInput(input: string): string {
  const trimmed = input.trim();
  if (sensitivePattern.test(trimmed)) {
    return "[redacted potentially sensitive content]";
  }
  return trimmed;
}

export function sanitizeModelOutput(output: string): string {
  return output.trim();
}

export const ToolErrorSchema = z.object({
  ok: z.literal(false),
  errorType: z.string(),
  message: z.string(),
  needsHuman: z.boolean().default(true)
});

export type ToolError = z.infer<typeof ToolErrorSchema>;

function normalizeToolResult(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function withToolErrorHandling(
  fn: (input: unknown) => Promise<unknown>,
  toolName: string
): (input: unknown) => Promise<unknown | ToolError> {
  return async (input: unknown): Promise<unknown | ToolError> => {
    try {
      const output = await fn(input);
      traceToolCall({
        toolName,
        input,
        output
      });
      return normalizeToolResult(output);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unknown tool error";

      const errorPayload: ToolError = {
        ok: false,
        errorType: toolName,
        message,
        needsHuman: true
      };

      traceToolCall({
        toolName,
        input,
        error: message
      });

      return normalizeToolResult(errorPayload);
    }
  };
}
