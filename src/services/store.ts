import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Chat, Draft, Message, StoreSnapshot, Template } from "../types.js";

const CHATS_FILE = "chats.json";
const MESSAGES_FILE = "messages.ndjson";
const DRAFTS_FILE = "drafts.json";
const TEMPLATES_FILE = "templates.json";

export class JsonStore {
  private snapshot: StoreSnapshot = {
    chats: [],
    messages: [],
    drafts: [],
    templates: [],
  };
  private writeChain: Promise<void> = Promise.resolve();
  private loaded = false;

  constructor(private readonly dataDir: string) {}

  get directory(): string {
    return this.dataDir;
  }

  async load(): Promise<StoreSnapshot> {
    await mkdir(this.dataDir, { recursive: true });
    this.snapshot = {
      chats: await readJsonArray<Chat>(path.join(this.dataDir, CHATS_FILE)),
      messages: await readNdjson<Message>(path.join(this.dataDir, MESSAGES_FILE)),
      drafts: await readJsonArray<Draft>(path.join(this.dataDir, DRAFTS_FILE)),
      templates: await readJsonArray<Template>(path.join(this.dataDir, TEMPLATES_FILE)),
    };
    this.loaded = true;
    return this.getSnapshot();
  }

  getSnapshot(): StoreSnapshot {
    return {
      chats: [...this.snapshot.chats],
      messages: [...this.snapshot.messages],
      drafts: [...this.snapshot.drafts],
      templates: [...this.snapshot.templates],
    };
  }

  async replaceAll(next: StoreSnapshot): Promise<void> {
    this.ensureLoaded();
    this.snapshot = {
      chats: [...next.chats],
      messages: [...next.messages],
      drafts: [...next.drafts],
      templates: [...next.templates],
    };
    await this.persist();
  }

  async upsertChat(chat: Chat): Promise<void> {
    this.ensureLoaded();
    const index = this.snapshot.chats.findIndex((item) => item.chat_id === chat.chat_id);
    if (index >= 0) {
      this.snapshot.chats[index] = chat;
    } else {
      this.snapshot.chats.push(chat);
    }
    await this.persist();
  }

  async upsertMessages(messages: Message[]): Promise<number> {
    this.ensureLoaded();
    const existing = new Set(this.snapshot.messages.map((message) => message.message_id));
    let inserted = 0;
    for (const message of messages) {
      if (existing.has(message.message_id)) {
        continue;
      }
      this.snapshot.messages.push(message);
      existing.add(message.message_id);
      inserted += 1;
    }
    this.recomputeChats();
    await this.persist();
    return inserted;
  }

  async saveDraft(draft: Draft): Promise<void> {
    this.ensureLoaded();
    const index = this.snapshot.drafts.findIndex((item) => item.draft_id === draft.draft_id);
    if (index >= 0) {
      this.snapshot.drafts[index] = draft;
    } else {
      this.snapshot.drafts.push(draft);
    }
    await this.persist();
  }

  async replaceTemplates(templates: Template[]): Promise<void> {
    this.ensureLoaded();
    this.snapshot.templates = [...templates];
    await this.persist();
  }

  findChat(chatId: string): Chat | undefined {
    return this.snapshot.chats.find((chat) => chat.chat_id === chatId);
  }

  findDraft(draftId: string): Draft | undefined {
    return this.snapshot.drafts.find((draft) => draft.draft_id === draftId);
  }

  messagesForChat(chatId: string): Message[] {
    return this.snapshot.messages
      .filter((message) => message.chat_id === chatId)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  private recomputeChats(): void {
    const byChat = new Map<string, Message[]>();
    for (const message of this.snapshot.messages) {
      const list = byChat.get(message.chat_id) ?? [];
      list.push(message);
      byChat.set(message.chat_id, list);
    }

    this.snapshot.chats = this.snapshot.chats.map((chat) => {
      const messages = (byChat.get(chat.chat_id) ?? []).sort((a, b) =>
        a.timestamp.localeCompare(b.timestamp),
      );
      const last = messages.at(-1);
      const lastOutboundIndex = [...messages]
        .reverse()
        .findIndex((message) => message.direction === "outbound");
      const unread =
        lastOutboundIndex === -1
          ? messages.filter((message) => message.direction === "inbound").length
          : messages
              .slice(messages.length - lastOutboundIndex)
              .filter((message) => message.direction === "inbound").length;
      return {
        ...chat,
        message_count: messages.length,
        unread_count: unread,
        last_message_at: last?.timestamp,
        last_message_preview: last?.body,
      };
    });
  }

  private ensureLoaded(): void {
    if (!this.loaded) {
      throw new Error("Store has not been loaded");
    }
  }

  private async persist(): Promise<void> {
    this.writeChain = this.writeChain.then(async () => {
      await mkdir(this.dataDir, { recursive: true });
      await writeFile(
        path.join(this.dataDir, CHATS_FILE),
        `${JSON.stringify(this.snapshot.chats, null, 2)}\n`,
        "utf8",
      );
      await writeFile(
        path.join(this.dataDir, MESSAGES_FILE),
        this.snapshot.messages.map((message) => JSON.stringify(message)).join("\n") +
          (this.snapshot.messages.length > 0 ? "\n" : ""),
        "utf8",
      );
      await writeFile(
        path.join(this.dataDir, DRAFTS_FILE),
        `${JSON.stringify(this.snapshot.drafts, null, 2)}\n`,
        "utf8",
      );
      await writeFile(
        path.join(this.dataDir, TEMPLATES_FILE),
        `${JSON.stringify(this.snapshot.templates, null, 2)}\n`,
        "utf8",
      );
    });
    await this.writeChain;
  }
}

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch (error) {
    if (isNotFound(error)) {
      return [];
    }
    throw error;
  }
}

async function readNdjson<T>(filePath: string): Promise<T[]> {
  try {
    const raw = await readFile(filePath, "utf8");
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as T);
  } catch (error) {
    if (isNotFound(error)) {
      return [];
    }
    throw error;
  }
}

function isNotFound(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "ENOENT");
}
