import { URGENCY_KEYWORDS } from "../constants.js";
import type { Chat, Message, TriageItem } from "../types.js";
import { containsQuestion, normalizeForSearch, previewText } from "../utils/text.js";

export function triageInbox(
  chats: Chat[],
  messages: Message[],
  now = new Date(),
): TriageItem[] {
  const byChat = new Map<string, Message[]>();
  for (const message of messages) {
    const list = byChat.get(message.chat_id) ?? [];
    list.push(message);
    byChat.set(message.chat_id, list);
  }

  const items: TriageItem[] = [];
  for (const chat of chats) {
    const chatMessages = (byChat.get(chat.chat_id) ?? [])
      .filter((message) => message.direction !== "system")
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (chatMessages.length === 0) {
      continue;
    }

    const last = chatMessages.at(-1);
    const lastInbound = [...chatMessages].reverse().find((message) => message.direction === "inbound");
    const lastOutbound = [...chatMessages].reverse().find((message) => message.direction === "outbound");
    const unanswered = Boolean(
      lastInbound && (!lastOutbound || lastInbound.timestamp > lastOutbound.timestamp),
    );
    const inboundSinceReply = unanswered
      ? chatMessages.filter(
          (message) =>
            message.direction === "inbound" &&
            (!lastOutbound || message.timestamp > lastOutbound.timestamp),
        )
      : [];
    const combinedInbound = inboundSinceReply.map((message) => message.body).join("\n");
    const hasQuestion = inboundSinceReply.some((message) => containsQuestion(message.body));
    const urgency = findUrgencyKeywords(combinedInbound);
    const waitSeconds = lastInbound
      ? Math.max(0, Math.floor((now.getTime() - Date.parse(lastInbound.timestamp)) / 1000))
      : 0;

    let score = 0;
    const reasons: string[] = [];
    if (unanswered) {
      score += 40;
      reasons.push("unanswered_inbound");
    }
    if (hasQuestion) {
      score += 20;
      reasons.push("unanswered_question");
    }
    if (urgency.length > 0) {
      score += 15 + Math.min(15, urgency.length * 5);
      reasons.push("urgency_keywords");
    }
    if (unanswered) {
      const waitHours = waitSeconds / 3600;
      const waitScore = Math.min(30, Math.round(waitHours * 2));
      score += waitScore;
      if (waitScore > 0) {
        reasons.push("waiting_for_reply");
      }
    }
    if (last?.direction === "outbound") {
      score = Math.max(0, score - 25);
      reasons.push("already_replied");
    }

    if (score <= 0 && !unanswered) {
      continue;
    }

    items.push({
      chat_id: chat.chat_id,
      chat_name: chat.name,
      priority_score: score,
      reasons,
      unanswered,
      has_question: hasQuestion,
      urgency_keywords: urgency,
      wait_seconds: unanswered ? waitSeconds : 0,
      last_inbound_at: lastInbound?.timestamp,
      last_message_preview: last ? previewText(last.body) : undefined,
      last_sender: last?.sender,
    });
  }

  return items.sort((a, b) => b.priority_score - a.priority_score || b.wait_seconds - a.wait_seconds);
}

export function findUrgencyKeywords(text: string): string[] {
  const normalized = normalizeForSearch(text);
  return URGENCY_KEYWORDS.filter((keyword) => normalized.includes(normalizeForSearch(keyword)));
}
