#!/usr/bin/env node
import "./polyfill.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { WhatsAppApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createHttpApp } from "./http.js";
import { createWhatsAppServer } from "./server.js";
import { logger } from "./utils/logger.js";

function printHelp(): void {
  process.stderr.write(`whatsapp-mcp-server

Usage:
  whatsapp-mcp-server [--demo] [--http] [--port 3000]

Options:
  --demo        Load the built-in bilingual sample inbox
  --http        Serve Streamable HTTP on /mcp plus /webhook and /health
  --port PORT   HTTP port (default PORT env or 3000)
  --help        Show this help

Safety:
  Sending stays disabled unless WHATSAPP_ALLOW_SEND=true and
  whatsapp_send_draft is called with confirm: true.
`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    return;
  }

  const config = loadConfig(process.env, argv);
  const portFlagIndex = argv.indexOf("--port");
  if (portFlagIndex >= 0) {
    const parsed = Number.parseInt(argv[portFlagIndex + 1] ?? "", 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      config.httpPort = parsed;
    }
  }

  const app = new WhatsAppApp({ config });
  await app.init();

  if (argv.includes("--http")) {
    const httpApp = createHttpApp(app);
    await new Promise<void>((resolve) => {
      httpApp.listen(config.httpPort, config.httpHost, () => {
        logger.info(
          `HTTP server listening on http://${config.httpHost}:${config.httpPort} (MCP /mcp, webhook /webhook, health /health)`,
        );
        resolve();
      });
    });
    return;
  }

  const server = createWhatsAppServer(app);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("WhatsApp MCP server running on stdio");
}

main().catch((error: unknown) => {
  logger.error("Fatal startup error", {
    message: error instanceof Error ? error.message : "unknown",
  });
  process.exit(1);
});
