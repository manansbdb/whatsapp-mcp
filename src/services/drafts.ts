import { randomBytes } from "node:crypto";
import type { AppConfig } from "../config.js";
import { isCloudConfigured } from "../config.js";
import type { Chat, Draft, Message } from "../types.js";
import { AppError } from "../utils/errors.js";
import type { GraphClient } from "./graph-client.js";
import type { JsonStore } from "./store.js";

export class DraftService {
  constructor(
    private readonly store: JsonStore,
    private readonly config: AppConfig,
    private readonly graph: GraphClient,
  ) {}

  list(status?: Draft["status"]): Draft[] {
    const drafts = this.store.getSnapshot().drafts;
    const filtered = status ? drafts.filter((draft) => draft.status === status) : drafts;
    return filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async create(input: {
    chat_id: string;
    body: string;
    recipient?: string;
    reply_to_message_id?: string;
  }): Promise<Draft> {
    const chat = this.store.findChat(input.chat_id);
    if (!chat) {
      throw new AppError(
        `Chat '${input.chat_id}' was not found. Use whatsapp_list_chats to pick a valid chat_id.`,
        "CHAT_NOT_FOUND",
        404,
      );
    }
    const recipient = (input.recipient ?? chat.phone ?? chat.chat_id).trim();
    if (!recipient) {
      throw new AppError("A recipient phone number or chat identifier is required.", "INVALID_RECIPIENT");
    }
    const now = new Date().toISOString();
    const draft: Draft = {
      draft_id: `draft_${randomBytes(8).toString("hex")}`,
      chat_id: chat.chat_id,
      recipient,
      body: input.body,
      reply_to_message_id: input.reply_to_message_id,
      created_at: now,
      updated_at: now,
      status: "pending",
    };
    await this.store.saveDraft(draft);
    return draft;
  }

  async discard(draftId: string): Promise<Draft> {
    const draft = this.requireDraft(draftId);
    if (draft.status === "sent") {
      throw new AppError("Sent drafts cannot be discarded.", "DRAFT_ALREADY_SENT");
    }
    if (draft.status === "discarded") {
      return draft;
    }
    const updated: Draft = {
      ...draft,
      status: "discarded",
      updated_at: new Date().toISOString(),
    };
    await this.store.saveDraft(updated);
    return updated;
  }

  async send(draftId: string, confirm: boolean): Promise<{ draft: Draft; message: Message }> {
    const draft = this.requireDraft(draftId);
    if (draft.status !== "pending") {
      throw new AppError(
        `Draft '${draftId}' is ${draft.status} and cannot be sent.`,
        "DRAFT_NOT_PENDING",
      );
    }
    if (!this.config.allowSend) {
      throw new AppError(
        "Sending is disabled by safety default. Set WHATSAPP_ALLOW_SEND=true and call whatsapp_send_draft with confirm: true after a human reviews the draft.",
        "SEND_DISABLED",
        403,
      );
    }
    if (confirm !== true) {
      throw new AppError(
        "Refusing to send without explicit confirmation. Call whatsapp_send_draft with confirm: true after reviewing the draft body and recipient.",
        "CONFIRM_REQUIRED",
        400,
      );
    }

    const chat = this.store.findChat(draft.chat_id);
    let sentMessageId = `local:${draft.draft_id}`;

    if (!this.config.demo && isCloudConfigured(this.config)) {
      const result = await this.graph.sendTextMessage({
        to: draft.recipient,
        body: draft.body,
        replyToMessageId: draft.reply_to_message_id,
      });
      sentMessageId = result.messageId;
    } else if (!this.config.demo && !isCloudConfigured(this.config)) {
      throw new AppError(
        "Cloud API credentials are missing. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID, or run with --demo to simulate a local send.",
        "CLOUD_NOT_CONFIGURED",
        400,
      );
    }

    const now = new Date().toISOString();
    const sentDraft: Draft = {
      ...draft,
      status: "sent",
      updated_at: now,
      sent_at: now,
      sent_message_id: sentMessageId,
    };
    await this.store.saveDraft(sentDraft);

    const outbound: Message = {
      message_id: sentMessageId,
      chat_id: draft.chat_id,
      sender: "You",
      body: draft.body,
      timestamp: now,
      direction: "outbound",
      source: this.config.demo ? "demo" : "cloud",
      reply_to_message_id: draft.reply_to_message_id,
    };
    await this.store.upsertMessages([outbound]);
    if (chat) {
      await this.store.upsertChat({
        ...chat,
        last_message_at: now,
        last_message_preview: draft.body,
      });
    }

    return { draft: sentDraft, message: outbound };
  }

  private requireDraft(draftId: string): Draft {
    const draft = this.store.findDraft(draftId);
    if (!draft) {
      throw new AppError(
        `Draft '${draftId}' was not found. Use whatsapp_list_drafts to find pending drafts.`,
        "DRAFT_NOT_FOUND",
        404,
      );
    }
    return draft;
  }
}

export function recipientForChat(chat: Chat): string {
  return chat.phone ?? chat.chat_id;
}
