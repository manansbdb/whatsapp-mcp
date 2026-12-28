import { createHmac, timingSafeEqual } from "node:crypto";
import type { Chat, Message } from "../types.js";
import { AppError } from "../utils/errors.js";

export interface WebhookVerifyQuery {
  mode?: string;
  token?: string;
  challenge?: string;
}

export function verifyWebhookChallenge(
  query: WebhookVerifyQuery,
  expectedToken: string | undefined,
): string {
  if (!expectedToken) {
    throw new AppError(
      "WHATSAPP_WEBHOOK_VERIFY_TOKEN is not set, so webhook verification cannot succeed.",
      "WEBHOOK_NOT_CONFIGURED",
      403,
    );
  }
  if (query.mode !== "subscribe" || query.token !== expectedToken || !query.challenge) {
    throw new AppError("Webhook verification failed.", "WEBHOOK_VERIFY_FAILED", 403);
  }
  return query.challenge;
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string | undefined,
): void {
  if (!appSecret) {
    return;
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    throw new AppError("Missing or invalid X-Hub-Signature-256 header.", "WEBHOOK_SIGNATURE_INVALID", 401);
  }
  const received = signatureHeader.slice("sha256=".length);
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const receivedBuffer = Buffer.from(received, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    throw new AppError("Webhook HMAC signature mismatch.", "WEBHOOK_SIGNATURE_INVALID", 401);
  }
}

export function signWebhookBody(rawBody: Buffer | string, appSecret: string): string {
  const body = typeof rawBody === "string" ? Buffer.from(rawBody) : rawBody;
  return `sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}`;
}

interface WebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        metadata?: { display_phone_number?: string; phone_number_id?: string };
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string; user_id?: string }>;
        messages?: Array<Record<string, unknown>>;
        statuses?: Array<Record<string, unknown>>;
      };
    }>;
  }>;
}

export function extractInboundMessages(payload: unknown): { chats: Chat[]; messages: Message[] } {
  const data = payload as WebhookPayload;
  const chats = new Map<string, Chat>();
  const messages: Message[] = [];

  for (const entry of data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages) {
        continue;
      }
      const contacts = value.contacts ?? [];
      for (const raw of value.messages) {
        const from =
          stringField(raw.from) ??
          stringField(raw.from_user_id) ??
          contacts[0]?.wa_id ??
          contacts[0]?.user_id;
        const messageId = stringField(raw.id);
        if (!from || !messageId) {
          continue;
        }
        const contact = contacts.find((item) => item.wa_id === from || item.user_id === from);
        const name = contact?.profile?.name ?? from;
        const chatId = `cloud:${from}`;
        const timestamp = toIso(stringField(raw.timestamp));
        const body = extractBody(raw);
        chats.set(chatId, {
          chat_id: chatId,
          name,
          source: "cloud",
          phone: from,
          message_count: 0,
          unread_count: 0,
        });
        messages.push({
          message_id: messageId,
          chat_id: chatId,
          sender: name,
          body,
          timestamp,
          direction: "inbound",
          source: "cloud",
        });
      }
    }
  }

  return { chats: [...chats.values()], messages };
}

function extractBody(raw: Record<string, unknown>): string {
  const type = stringField(raw.type) ?? "unknown";
  if (type === "text" && isRecord(raw.text) && typeof raw.text.body === "string") {
    return raw.text.body;
  }
  if (type === "button" && isRecord(raw.button) && typeof raw.button.text === "string") {
    return raw.button.text;
  }
  if (type === "interactive" && isRecord(raw.interactive)) {
    return JSON.stringify(raw.interactive);
  }
  if (isRecord(raw[type]) && typeof raw[type] === "object") {
    const media = raw[type] as Record<string, unknown>;
    if (typeof media.caption === "string" && media.caption.trim()) {
      return media.caption;
    }
  }
  return `[${type} message]`;
}

function stringField(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function toIso(timestamp: string | undefined): string {
  if (!timestamp) {
    return new Date().toISOString();
  }
  const numeric = Number.parseInt(timestamp, 10);
  if (Number.isFinite(numeric)) {
    const ms = numeric > 1_000_000_000_000 ? numeric : numeric * 1000;
    return new Date(ms).toISOString();
  }
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString();
}
