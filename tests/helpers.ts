import "../src/polyfill.js";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { WhatsAppApp } from "../src/app.js";
import type { AppConfig } from "../src/config.js";

export async function createTestApp(
  overrides: Partial<AppConfig> = {},
): Promise<{ app: WhatsAppApp; dataDir: string }> {
  const dataDir = overrides.dataDir ?? (await mkdtemp(path.join(os.tmpdir(), "whatsapp-mcp-")));
  const config: AppConfig = {
    demo: true,
    dataDir,
    allowSend: false,
    graphBaseUrl: "https://graph.facebook.com",
    graphApiVersion: "v21.0",
    httpHost: "127.0.0.1",
    httpPort: 3000,
    selfNames: [],
    ...overrides,
  };
  const app = new WhatsAppApp({
    config,
    http: { sleep: async () => undefined },
  });
  await app.init();
  return { app, dataDir };
}
