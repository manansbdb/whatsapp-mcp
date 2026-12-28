import { describe, expect, it } from "vitest";
import { searchMessages } from "../../src/services/search.js";
import type { Chat, Message } from "../../src/types.js";
import { normalizeForSearch } from "../../src/utils/text.js";

const chats: Chat[] = [
  {
    chat_id: "c1",
    name: "Maria Silva",
    source: "demo",
    message_count: 2,
    unread_count: 1,
  },
];

const messages: Message[] = [
  {
    message_id: "1",
    chat_id: "c1",
    sender: "Maria Silva",
    body: "Preciso de um orçamento urgente",
    timestamp: "2024-03-15T14:30:00.000Z",
    direction: "inbound",
    source: "demo",
  },
  {
    message_id: "2",
    chat_id: "c1",
    sender: "You",
    body: "Segue a cotação",
    timestamp: "2024-03-15T15:00:00.000Z",
    direction: "outbound",
    source: "demo",
  },
];

describe("full-text search", () => {
  it("normalizes diacritics and case", () => {
    expect(normalizeForSearch("Orçamento")).toBe("orcamento");
    const hits = searchMessages(messages, chats, { query: "ORCAMENTO" });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.message.message_id).toBe("1");
  });

  it("filters by chat, sender, direction, and date", () => {
    const hits = searchMessages(messages, chats, {
      query: "cotacao",
      chat_id: "c1",
      sender: "you",
      direction: "outbound",
      from_date: "2024-03-15",
      to_date: "2024-03-15",
    });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.message.direction).toBe("outbound");
  });
});
