import { readdir } from "node:fs/promises";
import type { AppConfig } from "./config.js";
import { isCloudConfigured } from "./config.js";
import { GRAPH_API_VERSION } from "./constants.js";
import { buildDemoDataset } from "./services/demo.js";
import { DraftService } from "./services/drafts.js";
import { GraphClient } from "./services/graph-client.js";
import { importExports, type ImportResult } from "./services/importer.js";
import { searchMessages, type SearchFilters } from "./services/search.js";
import { JsonStore } from "./services/store.js";
import { triageInbox } from "./services/triage.js";
import { extractInboundMessages } from "./services/webhook.js";
import type {
  AppStatus,
  Chat,
  Draft,
  Message,
  SearchHit,
  ServerMode,
  Template,
  TriageItem,
} from "./types.js";
import { AppError } from "./utils/errors.js";
import { HttpClient, type HttpClientOptions } from "./utils/http-client.js";
import { paginate } from "./utils/pagination.js";

export interface WhatsAppAppOptions {
  config: AppConfig;
  http?: HttpClientOptions;
}

export class WhatsAppApp {
  readonly store: JsonStore;
  readonly drafts: DraftService;
  readonly graph: GraphClient;
  readonly config: AppConfig;

  constructor(options: WhatsAppAppOptions) {
    this.config = options.config;
    this.store = new JsonStore(options.config.dataDir);
    const http = new HttpClient(options.http);
    this.graph = new GraphClient(options.config, http);
    this.drafts = new DraftService(this.store, options.config, this.graph);
  }

  async init(): Promise<void> {
    await this.store.load();
    if (this.config.demo) {
      await this.seedDemoIfNeeded();
    }
  }

  getStatus(): AppStatus {
    const snapshot = this.store.getSnapshot();
    return {
      ok: true,
      mode: this.detectMode(),
      demo: this.config.demo,
      allow_send: this.config.allowSend,
      cloud_configured: isCloudConfigured(this.config),
      webhook_configured: Boolean(this.config.webhookVerifyToken),
      data_dir: this.config.dataDir,
      chat_count: snapshot.chats.length,
      message_count: snapshot.messages.length,
      pending_draft_count: snapshot.drafts.filter((draft) => draft.status === "pending").length,
      graph_api_version: GRAPH_API_VERSION,
    };
  }

  listChats(limit?: number, offset?: number): { chats: Chat[]; pagination: ReturnType<typeof paginate<Chat>>["pagination"] } {
    const chats = [...this.store.getSnapshot().chats].sort((a, b) =>
      (b.last_message_at ?? "").localeCompare(a.last_message_at ?? ""),
    );
    const { page, pagination } = paginate(chats, limit, offset);
    return { chats: page, pagination };
  }

  getMessages(
    chatId: string,
    limit?: number,
    offset?: number,
  ): { chat: Chat; messages: Message[]; pagination: ReturnType<typeof paginate<Message>>["pagination"] } {
    const chat = this.store.findChat(chatId);
    if (!chat) {
      throw new AppError(
        `Chat '${chatId}' was not found. Use whatsapp_list_chats to pick a valid chat_id.`,
        "CHAT_NOT_FOUND",
        404,
      );
    }
    const messages = this.store.messagesForChat(chatId);
    const { page, pagination } = paginate(messages, limit, offset);
    return { chat, messages: page, pagination };
  }

  search(filters: SearchFilters, limit?: number, offset?: number): {
    hits: SearchHit[];
    pagination: ReturnType<typeof paginate<SearchHit>>["pagination"];
  } {
    const snapshot = this.store.getSnapshot();
    const hits = searchMessages(snapshot.messages, snapshot.chats, filters);
    const { page, pagination } = paginate(hits, limit, offset);
    return { hits: page, pagination };
  }

  triage(limit?: number, offset?: number): {
    items: TriageItem[];
    pagination: ReturnType<typeof paginate<TriageItem>>["pagination"];
  } {
    const snapshot = this.store.getSnapshot();
    const items = triageInbox(snapshot.chats, snapshot.messages);
    const { page, pagination } = paginate(items, limit, offset);
    return { items: page, pagination };
  }

  async importExport(filePath?: string): Promise<ImportResult> {
    return importExports({
      store: this.store,
      dataDir: this.config.dataDir,
      filePath,
      selfNames: this.config.selfNames,
    });
  }

  async listTemplates(limit?: number, offset?: number): Promise<{
    templates: Template[];
    source: "demo" | "cloud" | "store";
    pagination: ReturnType<typeof paginate<Template>>["pagination"];
  }> {
    let templates = this.store.getSnapshot().templates;
    let source: "demo" | "cloud" | "store" = this.config.demo ? "demo" : "store";

    if (!this.config.demo && this.config.accessToken && this.config.businessAccountId) {
      templates = await this.graph.listTemplates();
      await this.store.replaceTemplates(templates);
      source = "cloud";
    }

    const { page, pagination } = paginate(templates, limit, offset);
    return { templates: page, source, pagination };
  }

  async ingestWebhook(payload: unknown): Promise<{ stored_messages: number }> {
    const extracted = extractInboundMessages(payload);
    for (const chat of extracted.chats) {
      const existing = this.store.findChat(chat.chat_id);
      await this.store.upsertChat(existing ? { ...existing, name: chat.name, phone: chat.phone } : chat);
    }
    const stored = await this.store.upsertMessages(extracted.messages);
    return { stored_messages: stored };
  }

  listDrafts(status?: Draft["status"], limit?: number, offset?: number): {
    drafts: Draft[];
    pagination: ReturnType<typeof paginate<Draft>>["pagination"];
  } {
    const drafts = this.drafts.list(status);
    const { page, pagination } = paginate(drafts, limit, offset);
    return { drafts: page, pagination };
  }

  private detectMode(): ServerMode {
    if (this.config.demo && isCloudConfigured(this.config)) {
      return "hybrid";
    }
    if (this.config.demo) {
      return "demo";
    }
    if (isCloudConfigured(this.config)) {
      return "cloud";
    }
    return "offline";
  }

  private async seedDemoIfNeeded(): Promise<void> {
    const snapshot = this.store.getSnapshot();
    const hasDemo = snapshot.chats.some((chat) => chat.source === "demo");
    if (hasDemo) {
      return;
    }
    const demo = buildDemoDataset();
    for (const chat of demo.chats) {
      await this.store.upsertChat(chat);
    }
    await this.store.upsertMessages(demo.messages);
    if (snapshot.templates.length === 0) {
      await this.store.replaceTemplates(demo.templates);
    }
  }
}

export async function dataDirHasExports(dataDir: string): Promise<boolean> {
  try {
    const entries = await readdir(dataDir);
    return entries.some((name) => name.toLowerCase().endsWith(".txt"));
  } catch {
    return false;
  }
}
