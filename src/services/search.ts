import type { Chat, Message, SearchHit } from "../types.js";
import { normalizeForSearch, snippetAround } from "../utils/text.js";

export interface SearchFilters {
  query: string;
  chat_id?: string;
  sender?: string;
  from_date?: string;
  to_date?: string;
  direction?: Message["direction"];
}

export function searchMessages(
  messages: Message[],
  chats: Chat[],
  filters: SearchFilters,
): SearchHit[] {
  const query = normalizeForSearch(filters.query);
  const senderFilter = filters.sender ? normalizeForSearch(filters.sender) : undefined;
  const chatNames = new Map(chats.map((chat) => [chat.chat_id, chat.name]));
  const from = filters.from_date ? Date.parse(filters.from_date) : undefined;
  const to = filters.to_date ? Date.parse(endOfDay(filters.to_date)) : undefined;

  return messages
    .filter((message) => {
      if (filters.chat_id && message.chat_id !== filters.chat_id) {
        return false;
      }
      if (filters.direction && message.direction !== filters.direction) {
        return false;
      }
      if (senderFilter && !normalizeForSearch(message.sender).includes(senderFilter)) {
        return false;
      }
      const ts = Date.parse(message.timestamp);
      if (from !== undefined && Number.isFinite(from) && ts < from) {
        return false;
      }
      if (to !== undefined && Number.isFinite(to) && ts > to) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = normalizeForSearch(`${message.sender} ${message.body}`);
      return haystack.includes(query);
    })
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((message) => ({
      message,
      chat_name: chatNames.get(message.chat_id) ?? message.chat_id,
      snippet: snippetAround(message.body, filters.query),
    }));
}

function endOfDay(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T23:59:59.999Z`;
  }
  return value;
}
