import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { WhatsAppApp } from "../app.js";
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from "../constants.js";
import { runTool } from "./response.js";

const limitSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_PAGE_LIMIT)
  .default(DEFAULT_PAGE_LIMIT)
  .describe("Maximum number of items to return (1-100).");

const offsetSchema = z
  .number()
  .int()
  .min(0)
  .default(0)
  .describe("Number of items to skip for pagination.");

const paginationOutput = {
  total: z.number(),
  count: z.number(),
  limit: z.number(),
  offset: z.number(),
  has_more: z.boolean(),
  next_offset: z.number().optional(),
};

const chatSchema = z.object({
  chat_id: z.string(),
  name: z.string(),
  source: z.enum(["demo", "export", "cloud"]),
  phone: z.string().optional(),
  last_message_at: z.string().optional(),
  last_message_preview: z.string().optional(),
  message_count: z.number(),
  unread_count: z.number(),
});

const messageSchema = z.object({
  message_id: z.string(),
  chat_id: z.string(),
  sender: z.string(),
  body: z.string(),
  timestamp: z.string(),
  direction: z.enum(["inbound", "outbound", "system"]),
  source: z.enum(["demo", "export", "cloud"]),
  reply_to_message_id: z.string().optional(),
});

const draftSchema = z.object({
  draft_id: z.string(),
  chat_id: z.string(),
  recipient: z.string(),
  body: z.string(),
  reply_to_message_id: z.string().optional(),
  created_at: z.string(),
  updated_at: z.string(),
  status: z.enum(["pending", "sent", "discarded"]),
  sent_at: z.string().optional(),
  sent_message_id: z.string().optional(),
});

export function registerTools(server: McpServer, app: WhatsAppApp): void {
  server.registerTool(
    "whatsapp_get_status",
    {
      title: "Get WhatsApp MCP Status",
      description:
        "Return the current server mode, safety lock, credential flags, and local store counts. Never returns tokens or secrets.\n\nUse when: checking whether demo, Cloud API, or offline export mode is active before other tools.\nDo NOT use when: you need chat content (use whatsapp_list_chats or whatsapp_get_messages).",
      inputSchema: {},
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        mode: z.enum(["demo", "cloud", "offline", "hybrid"]).optional(),
        demo: z.boolean().optional(),
        allow_send: z.boolean().optional(),
        cloud_configured: z.boolean().optional(),
        webhook_configured: z.boolean().optional(),
        data_dir: z.string().optional(),
        chat_count: z.number().optional(),
        message_count: z.number().optional(),
        pending_draft_count: z.number().optional(),
        graph_api_version: z.string().optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => runTool(() => ({ ...app.getStatus() })),
  );

  server.registerTool(
    "whatsapp_list_chats",
    {
      title: "List WhatsApp Chats",
      description:
        "List chats from the local store (demo, imported exports, and Cloud API webhooks), newest activity first.\n\nUse when: you need chat_id values before reading messages or drafting a reply.\nDo NOT use when: you already know the chat_id and need the transcript (use whatsapp_get_messages).",
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        truncation_message: z.string().optional(),
        chats: z.array(chatSchema).optional(),
        pagination: z.object(paginationOutput).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit, offset }) =>
      runTool(() => {
        const result = app.listChats(limit, offset);
        return { chats: result.chats, pagination: result.pagination };
      }),
  );

  server.registerTool(
    "whatsapp_get_messages",
    {
      title: "Get WhatsApp Chat Messages",
      description:
        "Read the stored transcript for one chat, oldest to newest within the page.\n\nUse when: reviewing a conversation before drafting a reply.\nDo NOT use when: you need to search across many chats (use whatsapp_search_messages).",
      inputSchema: {
        chat_id: z.string().min(1).max(200).describe("Chat identifier from whatsapp_list_chats."),
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        truncation_message: z.string().optional(),
        chat: chatSchema.optional(),
        messages: z.array(messageSchema).optional(),
        pagination: z.object(paginationOutput).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ chat_id, limit, offset }) =>
      runTool(() => {
        const result = app.getMessages(chat_id, limit, offset);
        return { chat: result.chat, messages: result.messages, pagination: result.pagination };
      }),
  );

  server.registerTool(
    "whatsapp_search_messages",
    {
      title: "Search WhatsApp Messages",
      description:
        "Full-text search across stored chats. Matching is case-insensitive and diacritic-normalized, so 'orcamento' finds 'orçamento'.\n\nUse when: locating a quote, payment question, or keyword across the inbox.\nDo NOT use when: you already have a chat_id and want the full transcript (use whatsapp_get_messages).",
      inputSchema: {
        query: z.string().min(1).max(200).describe("Search text. Diacritics are ignored."),
        chat_id: z.string().min(1).max(200).optional().describe("Optional chat_id filter."),
        sender: z.string().min(1).max(120).optional().describe("Optional sender name filter."),
        from_date: z
          .string()
          .min(4)
          .max(40)
          .optional()
          .describe("Inclusive start date (ISO-8601 or YYYY-MM-DD)."),
        to_date: z
          .string()
          .min(4)
          .max(40)
          .optional()
          .describe("Inclusive end date (ISO-8601 or YYYY-MM-DD)."),
        direction: z
          .enum(["inbound", "outbound", "system"])
          .optional()
          .describe("Optional direction filter."),
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        truncation_message: z.string().optional(),
        hits: z
          .array(
            z.object({
              chat_name: z.string(),
              snippet: z.string(),
              message: messageSchema,
            }),
          )
          .optional(),
        pagination: z.object(paginationOutput).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, chat_id, sender, from_date, to_date, direction, limit, offset }) =>
      runTool(() => {
        const result = app.search(
          { query, chat_id, sender, from_date, to_date, direction },
          limit,
          offset,
        );
        return { hits: result.hits, pagination: result.pagination };
      }),
  );

  server.registerTool(
    "whatsapp_triage_inbox",
    {
      title: "Triage WhatsApp Inbox",
      description:
        "Rank chats that need attention using unanswered inbound messages, questions, EN/PT/ES urgency keywords, and wait time since the last inbound message.\n\nUse when: deciding which conversations a human should handle first.\nDo NOT use when: you need the full transcript of one chat (use whatsapp_get_messages).",
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        truncation_message: z.string().optional(),
        items: z
          .array(
            z.object({
              chat_id: z.string(),
              chat_name: z.string(),
              priority_score: z.number(),
              reasons: z.array(z.string()),
              unanswered: z.boolean(),
              has_question: z.boolean(),
              urgency_keywords: z.array(z.string()),
              wait_seconds: z.number(),
              last_inbound_at: z.string().optional(),
              last_message_preview: z.string().optional(),
              last_sender: z.string().optional(),
            }),
          )
          .optional(),
        pagination: z.object(paginationOutput).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit, offset }) =>
      runTool(() => {
        const result = app.triage(limit, offset);
        return { items: result.items, pagination: result.pagination };
      }),
  );

  server.registerTool(
    "whatsapp_import_export",
    {
      title: "Import WhatsApp Chat Export",
      description:
        "Parse official WhatsApp .txt chat exports (iOS and Android, EN/PT/ES, multiline) into the local store. This is offline and does not use unofficial WhatsApp automation.\n\nUse when: ingesting a personal or business chat export for search and triage.\nDo NOT use when: messages should arrive live from the Cloud API webhook.",
      inputSchema: {
        file_path: z
          .string()
          .min(1)
          .max(500)
          .optional()
          .describe("Optional path to a .txt export. If omitted, every .txt file in WHATSAPP_DATA_DIR is imported."),
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        imported_messages: z.number().optional(),
        imported_chats: z.number().optional(),
        files: z
          .array(
            z.object({
              path: z.string(),
              chat_id: z.string(),
              chat_name: z.string(),
              imported_messages: z.number(),
            }),
          )
          .optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ file_path }) =>
      runTool(async () => {
        const result = await app.importExport(file_path);
        return { ...result };
      }),
  );

  server.registerTool(
    "whatsapp_create_draft",
    {
      title: "Create WhatsApp Draft",
      description:
        "Create a reviewable outbound draft. This never sends a WhatsApp message.\n\nUse when: proposing a reply for a human to inspect.\nDo NOT use when: the human has already approved sending (use whatsapp_send_draft with confirm: true).",
      inputSchema: {
        chat_id: z.string().min(1).max(200).describe("Target chat_id from whatsapp_list_chats."),
        body: z.string().min(1).max(4096).describe("Draft message body for human review."),
        recipient: z
          .string()
          .min(5)
          .max(32)
          .optional()
          .describe("Optional E.164 or WhatsApp phone number. Defaults to the chat phone."),
        reply_to_message_id: z
          .string()
          .min(1)
          .max(200)
          .optional()
          .describe("Optional message_id to quote as a contextual reply."),
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        draft: draftSchema.optional(),
        notice: z.string().optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ chat_id, body, recipient, reply_to_message_id }) =>
      runTool(async () => {
        const draft = await app.drafts.create({ chat_id, body, recipient, reply_to_message_id });
        return {
          draft,
          notice:
            "Draft stored as pending. Nothing was sent. A human must review it, set WHATSAPP_ALLOW_SEND=true, and call whatsapp_send_draft with confirm: true.",
        };
      }),
  );

  server.registerTool(
    "whatsapp_list_drafts",
    {
      title: "List WhatsApp Drafts",
      description:
        "List stored drafts and their status: pending, sent, or discarded.\n\nUse when: reviewing the human-in-the-loop queue.\nDo NOT use when: you need chat transcripts (use whatsapp_get_messages).",
      inputSchema: {
        status: z.enum(["pending", "sent", "discarded"]).optional().describe("Optional status filter."),
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        drafts: z.array(draftSchema).optional(),
        pagination: z.object(paginationOutput).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ status, limit, offset }) =>
      runTool(() => {
        const result = app.listDrafts(status, limit, offset);
        return { drafts: result.drafts, pagination: result.pagination };
      }),
  );

  server.registerTool(
    "whatsapp_discard_draft",
    {
      title: "Discard WhatsApp Draft",
      description:
        "Mark a pending draft as discarded so it cannot be sent.\n\nUse when: a human rejects the proposed reply.\nDo NOT use when: the draft should be sent (use whatsapp_send_draft after review).",
      inputSchema: {
        draft_id: z.string().min(1).max(80).describe("Draft identifier from whatsapp_create_draft."),
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        draft: draftSchema.optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ draft_id }) =>
      runTool(async () => {
        const draft = await app.drafts.discard(draft_id);
        return { draft };
      }),
  );

  server.registerTool(
    "whatsapp_send_draft",
    {
      title: "Send Approved WhatsApp Draft",
      description:
        "Send a previously reviewed draft. Requires BOTH WHATSAPP_ALLOW_SEND=true and confirm: true. Default configuration never sends.\n\nUse when: a human has read the draft and explicitly approved delivery.\nDo NOT use when: you only want to propose text (use whatsapp_create_draft) or sending is still locked.",
      inputSchema: {
        draft_id: z.string().min(1).max(80).describe("Pending draft identifier."),
        confirm: z
          .boolean()
          .describe("Must be true. This is the human confirmation that the draft may be sent."),
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        draft: draftSchema.optional(),
        message: messageSchema.optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ draft_id, confirm }) =>
      runTool(async () => {
        const result = await app.drafts.send(draft_id, confirm);
        return { draft: result.draft, message: result.message };
      }),
  );

  server.registerTool(
    "whatsapp_list_templates",
    {
      title: "List WhatsApp Message Templates",
      description:
        "List Cloud API templates (live Graph API when credentials exist) or demo/local templates otherwise.\n\nUse when: checking which approved templates exist for outbound business messaging.\nDo NOT use when: you need free-form chat history (use whatsapp_get_messages).",
      inputSchema: {
        limit: limitSchema,
        offset: offsetSchema,
      },
      outputSchema: {
        ok: z.boolean(),
        error: z.string().optional(),
        truncated: z.boolean().optional(),
        source: z.enum(["demo", "cloud", "store"]).optional(),
        templates: z
          .array(
            z.object({
              name: z.string(),
              language: z.string(),
              status: z.string(),
              category: z.string().optional(),
              body: z.string().optional(),
            }),
          )
          .optional(),
        pagination: z.object(paginationOutput).optional(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ limit, offset }) =>
      runTool(async () => {
        const result = await app.listTemplates(limit, offset);
        return {
          source: result.source,
          templates: result.templates,
          pagination: result.pagination,
        };
      }),
  );
}
