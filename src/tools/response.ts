import { stringifyLimited, truncateJson } from "../utils/truncate.js";
import { toSafeErrorMessage } from "../utils/errors.js";

export interface ToolTextResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}

export function okResult(data: Record<string, unknown>): ToolTextResult {
  const truncated = truncateJson(data);
  const payload: Record<string, unknown> = truncated.truncated
    ? {
        ...((truncated.data as Record<string, unknown>) ?? {}),
        truncated: true,
        truncation_message: truncated.truncation_message,
      }
    : { ...data, truncated: false };
  return {
    content: [{ type: "text", text: stringifyLimited(payload) }],
    structuredContent: payload,
  };
}

export function errorResult(error: unknown): ToolTextResult {
  const message = toSafeErrorMessage(error);
  const payload = { ok: false, error: message, truncated: false };
  return {
    content: [{ type: "text", text: `Error: ${message}` }],
    structuredContent: payload,
    isError: true,
  };
}

export async function runTool(
  handler: () => Promise<Record<string, unknown>> | Record<string, unknown>,
): Promise<ToolTextResult> {
  try {
    const data = await handler();
    return okResult({ ok: true, ...data });
  } catch (error) {
    return errorResult(error);
  }
}
