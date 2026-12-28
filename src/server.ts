import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WhatsAppApp } from "./app.js";
import { SERVER_NAME, SERVER_VERSION } from "./constants.js";
import { registerResources } from "./resources/register.js";
import { registerTools } from "./tools/register.js";

export function createWhatsAppServer(app: WhatsAppApp): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });
  registerTools(server, app);
  registerResources(server, app);
  return server;
}
