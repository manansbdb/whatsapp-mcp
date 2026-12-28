import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from "../constants.js";
import type { Pagination } from "../types.js";

export function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return DEFAULT_PAGE_LIMIT;
  }
  return Math.min(MAX_PAGE_LIMIT, Math.max(1, Math.trunc(limit)));
}

export function clampOffset(offset: number | undefined): number {
  if (offset === undefined || !Number.isFinite(offset) || offset < 0) {
    return 0;
  }
  return Math.trunc(offset);
}

export function paginate<T>(
  items: T[],
  limitInput: number | undefined,
  offsetInput: number | undefined,
): { page: T[]; pagination: Pagination } {
  const limit = clampLimit(limitInput);
  const offset = clampOffset(offsetInput);
  const page = items.slice(offset, offset + limit);
  const hasMore = offset + page.length < items.length;
  return {
    page,
    pagination: {
      total: items.length,
      count: page.length,
      limit,
      offset,
      has_more: hasMore,
      next_offset: hasMore ? offset + page.length : undefined,
    },
  };
}
