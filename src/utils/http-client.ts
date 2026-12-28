import {
  HTTP_INITIAL_BACKOFF_MS,
  HTTP_MAX_BACKOFF_MS,
  HTTP_MAX_RETRIES,
  HTTP_TIMEOUT_MS,
} from "../constants.js";
import { AppError, isRetryableStatus } from "./errors.js";
import { logger } from "./logger.js";

export type FetchLike = typeof fetch;

export interface HttpClientOptions {
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
}

export interface HttpRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  query?: Record<string, string | number | undefined>;
}

export interface HttpResponse<T> {
  status: number;
  data: T;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildUrl(baseUrl: string, query?: Record<string, string | number | undefined>): string {
  const url = new URL(baseUrl);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

function backoffMs(attempt: number): number {
  const delay = HTTP_INITIAL_BACKOFF_MS * 2 ** attempt;
  return Math.min(HTTP_MAX_BACKOFF_MS, delay);
}

export class HttpClient {
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: HttpClientOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? HTTP_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? HTTP_MAX_RETRIES;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? defaultSleep;
  }

  async request<T>(url: string, options: HttpRequestOptions = {}): Promise<HttpResponse<T>> {
    const method = options.method ?? "GET";
    const target = buildUrl(url, options.query);
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await this.fetchImpl(target, {
          method,
          headers: {
            Accept: "application/json",
            ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...options.headers,
          },
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
        });

        const text = await response.text();
        const data = parseJson<T>(text);

        if (!response.ok) {
          if (isRetryableStatus(response.status) && attempt < this.maxRetries) {
            logger.warn(`Retryable HTTP ${response.status} from Graph API`, {
              attempt: attempt + 1,
              method,
            });
            await this.sleep(backoffMs(attempt));
            continue;
          }
          throw new AppError(
            graphErrorMessage(response.status, data),
            "GRAPH_API_ERROR",
            response.status,
          );
        }

        return { status: response.status, data };
      } catch (error) {
        lastError = error;
        if (error instanceof AppError && !isRetryableStatus(error.status)) {
          throw error;
        }
        const retryable =
          error instanceof AppError
            ? isRetryableStatus(error.status)
            : isNetworkError(error);
        if (!retryable || attempt >= this.maxRetries) {
          if (error instanceof AppError) {
            throw error;
          }
          throw new AppError(
            isAbortError(error)
              ? "WhatsApp Cloud API request timed out after 30 seconds."
              : "WhatsApp Cloud API network error. Check connectivity and retry.",
            "GRAPH_NETWORK_ERROR",
            503,
          );
        }
        logger.warn("Retrying WhatsApp Cloud API request after network error", {
          attempt: attempt + 1,
          method,
        });
        await this.sleep(backoffMs(attempt));
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new AppError("WhatsApp Cloud API request failed.", "GRAPH_API_ERROR", 503);
  }
}

function parseJson<T>(text: string): T {
  if (!text) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return { raw: text } as T;
  }
}

function graphErrorMessage(status: number, data: unknown): string {
  const graphMessage = extractGraphMessage(data);
  if (status === 401 || status === 403) {
    return "WhatsApp Cloud API authentication failed. Check WHATSAPP_ACCESS_TOKEN and app permissions.";
  }
  if (status === 404) {
    return "WhatsApp Cloud API resource was not found. Check phone number ID or business account ID.";
  }
  if (status === 429) {
    return "WhatsApp Cloud API rate limit exceeded. Wait and retry.";
  }
  if (graphMessage) {
    return `WhatsApp Cloud API error (${status}): ${graphMessage}`;
  }
  return `WhatsApp Cloud API request failed with status ${status}.`;
}

function extractGraphMessage(data: unknown): string | undefined {
  if (!data || typeof data !== "object") {
    return undefined;
  }
  const record = data as { error?: { message?: unknown } };
  return typeof record.error?.message === "string" ? record.error.message : undefined;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

function isNetworkError(error: unknown): boolean {
  if (isAbortError(error)) {
    return true;
  }
  if (!(error instanceof Error)) {
    return false;
  }
  return /fetch|network|ECONNRESET|ENOTFOUND|ETIMEDOUT|socket/i.test(error.message);
}
