import "../../src/polyfill.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createWhatsAppServer } from "../../src/server.js";
import { createTestApp } from "../helpers.js";

async function connectClient(allowSend = false): Promise<{
  client: Client;
  close: () => Promise<void>;
}> {
  const { app } = await createTestApp({ allowSend, demo: true });
  const server = createWhatsAppServer(app);
  const client = new Client({ name: "whatsapp-mcp-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

function structured(result: { structuredContent?: unknown; content: Array<{ type: string; text?: string }> }): Record<string, unknown> {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent as Record<string, unknown>;
  }
  const text = result.content.find((item) => item.type === "text")?.text ?? "{}";
  return JSON.parse(text) as Record<string, unknown>;
}

describe("MCP tool integration", () => {
  it("lists the required whatsapp_ tools and resources", async () => {
    const { client, close } = await connectClient();
    try {
      const tools = await client.listTools();
      const names = tools.tools.map((tool) => tool.name).sort();
      expect(names).toEqual(
        [
          "whatsapp_create_draft",
          "whatsapp_discard_draft",
          "whatsapp_get_messages",
          "whatsapp_get_status",
          "whatsapp_import_export",
          "whatsapp_list_chats",
          "whatsapp_list_drafts",
          "whatsapp_list_templates",
          "whatsapp_search_messages",
          "whatsapp_send_draft",
          "whatsapp_triage_inbox",
        ].sort(),
      );
      for (const tool of tools.tools) {
        expect(tool.description).toMatch(/Use when:/);
        expect(tool.description).toMatch(/Do NOT use when:/);
        expect(tool.annotations).toBeDefined();
      }
      const resources = await client.listResources();
      const uris = resources.resources.map((resource) => resource.uri);
      expect(uris).toContain("whatsapp://status");
      expect(uris).toContain("whatsapp://triage/summary");
    } finally {
      await close();
    }
  });

  it("runs status, list, search, triage, and draft tools end to end", async () => {
    const { client, close } = await connectClient(false);
    try {
      const status = structured(await client.callTool({ name: "whatsapp_get_status", arguments: {} }));
      expect(status.ok).toBe(true);
      expect(status.mode).toBe("demo");
      expect(status.allow_send).toBe(false);
      expect(JSON.stringify(status)).not.toMatch(/EAA|token/i);

      const chats = structured(
        await client.callTool({ name: "whatsapp_list_chats", arguments: { limit: 10, offset: 0 } }),
      );
      expect(Array.isArray(chats.chats)).toBe(true);
      expect((chats.chats as unknown[]).length).toBeGreaterThan(0);

      const search = structured(
        await client.callTool({
          name: "whatsapp_search_messages",
          arguments: { query: "orcamento", limit: 10, offset: 0 },
        }),
      );
      expect((search.hits as unknown[]).length).toBeGreaterThan(0);

      const triage = structured(
        await client.callTool({ name: "whatsapp_triage_inbox", arguments: { limit: 10, offset: 0 } }),
      );
      expect((triage.items as Array<{ chat_id: string }>)[0]?.chat_id).toBeDefined();

      const created = structured(
        await client.callTool({
          name: "whatsapp_create_draft",
          arguments: {
            chat_id: "demo:maria-silva",
            body: "Olá Maria, envio o orçamento revisado.",
          },
        }),
      );
      const draft = created.draft as { draft_id: string; status: string };
      expect(draft.status).toBe("pending");

      const blocked = await client.callTool({
        name: "whatsapp_send_draft",
        arguments: { draft_id: draft.draft_id, confirm: true },
      });
      expect(blocked.isError).toBe(true);
      const blockedText = blocked.content.find((item) => item.type === "text");
      expect(blockedText && "text" in blockedText ? blockedText.text : "").toMatch(/WHATSAPP_ALLOW_SEND=true/);

      const templates = structured(
        await client.callTool({ name: "whatsapp_list_templates", arguments: { limit: 10, offset: 0 } }),
      );
      expect((templates.templates as unknown[]).length).toBeGreaterThan(0);

      const resource = await client.readResource({ uri: "whatsapp://status" });
      expect(resource.contents[0] && "text" in resource.contents[0] ? resource.contents[0].text : "").toContain(
        "demo",
      );
    } finally {
      await close();
    }
  });
});
