import { describe, expect, it } from "vitest";
import { findUrgencyKeywords, triageInbox } from "../../src/services/triage.js";
import type { Chat, Message } from "../../src/types.js";

const now = new Date("2024-03-16T12:00:00.000Z");

const chats: Chat[] = [
  { chat_id: "urgent", name: "João", source: "demo", message_count: 1, unread_count: 1 },
  { chat_id: "done", name: "Alex", source: "demo", message_count: 2, unread_count: 0 },
  { chat_id: "family", name: "Mãe", source: "demo", message_count: 1, unread_count: 1 },
];

const messages: Message[] = [
  {
    message_id: "u1",
    chat_id: "urgent",
    sender: "João",
    body: "ASAP: preciso do orçamento hoje?",
    timestamp: "2024-03-16T10:00:00.000Z",
    direction: "inbound",
    source: "demo",
  },
  {
    message_id: "d1",
    chat_id: "done",
    sender: "Alex",
    body: "Thanks!",
    timestamp: "2024-03-15T10:00:00.000Z",
    direction: "inbound",
    source: "demo",
  },
  {
    message_id: "d2",
    chat_id: "done",
    sender: "You",
    body: "You're welcome",
    timestamp: "2024-03-15T10:05:00.000Z",
    direction: "outbound",
    source: "demo",
  },
  {
    message_id: "f1",
    chat_id: "family",
    sender: "Mãe",
    body: "Chegou bem?",
    timestamp: "2024-03-16T11:00:00.000Z",
    direction: "inbound",
    source: "demo",
  },
];

describe("inbox triage", () => {
  it("detects EN/PT/ES urgency keywords with diacritics", () => {
    expect(findUrgencyKeywords("Preciso do orçamento urgente")).toEqual(
      expect.arrayContaining(["orçamento", "urgente"]),
    );
    expect(findUrgencyKeywords("payment deadline")).toEqual(
      expect.arrayContaining(["payment", "deadline"]),
    );
  });

  it("ranks unanswered urgent questions above already-replied chats", () => {
    const items = triageInbox(chats, messages, now);
    expect(items[0]?.chat_id).toBe("urgent");
    expect(items[0]?.unanswered).toBe(true);
    expect(items[0]?.has_question).toBe(true);
    expect(items[0]?.urgency_keywords.length).toBeGreaterThan(0);
    expect(items[0]?.wait_seconds).toBe(2 * 3600);
    const done = items.find((item) => item.chat_id === "done");
    expect(done).toBeUndefined();
    const family = items.find((item) => item.chat_id === "family");
    expect(family?.has_question).toBe(true);
    expect((items[0]?.priority_score ?? 0) > (family?.priority_score ?? 0)).toBe(true);
  });
});
