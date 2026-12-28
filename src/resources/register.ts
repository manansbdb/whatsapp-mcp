import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WhatsAppApp } from "../app.js";

export function registerResources(server: McpServer, app: WhatsAppApp): void {
  server.registerResource(
    "whatsapp-status",
    "whatsapp://status",
    {
      title: "WhatsApp MCP Status",
      description: "Read-only server mode, safety lock, and store counts. Never includes secrets.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(app.getStatus(), null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    "whatsapp-triage-summary",
    "whatsapp://triage/summary",
    {
      title: "WhatsApp Triage Summary",
      description: "Read-only ranked inbox triage summary for chats that need attention.",
      mimeType: "application/json",
    },
    async (uri) => {
      const triage = app.triage(20, 0);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(
              {
                generated_at: new Date().toISOString(),
                items: triage.items,
                pagination: triage.pagination,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );
}
