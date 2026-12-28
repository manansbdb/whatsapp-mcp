import { CHARACTER_LIMIT } from "../constants.js";

export interface TruncationResult<T> {
  data: T;
  truncated: boolean;
  truncation_message?: string;
}

export function truncateJson<T>(data: T, limit = CHARACTER_LIMIT): TruncationResult<T> {
  const serialized = JSON.stringify(data);
  if (serialized.length <= limit) {
    return { data, truncated: false };
  }

  if (Array.isArray(data)) {
    let size = data.length;
    while (size > 1) {
      size = Math.ceil(size / 2);
      const sliced = data.slice(0, size) as T;
      if (JSON.stringify(sliced).length <= limit) {
        return {
          data: sliced,
          truncated: true,
          truncation_message: `Response truncated to ${size} items to stay under ${limit} characters. Use offset/limit or narrower filters.`,
        };
      }
    }
  }

  const fallback = {
    truncated: true,
    truncation_message: `Response exceeded ${limit} characters and was truncated. Narrow the query or request a smaller page.`,
    preview: serialized.slice(0, Math.max(0, limit - 200)),
  } as T;

  return {
    data: fallback,
    truncated: true,
    truncation_message: `Response exceeded ${limit} characters and was truncated. Narrow the query or request a smaller page.`,
  };
}

export function stringifyLimited(data: unknown, limit = CHARACTER_LIMIT): string {
  const text = JSON.stringify(data, null, 2);
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, limit)}\n… truncated at ${limit} characters. Use pagination or filters.`;
}
