import "../../src/polyfill.js";
import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { createHttpApp } from "../../src/http.js";
import { signWebhookBody } from "../../src/services/webhook.js";
import { createTestApp } from "../helpers.js";

async function withHttp(
  run: (baseUrl: string) => Promise<void>,
  appSecret = "app-secret",
): Promise<void> {
  const { app } = await createTestApp({
    demo: false,
    webhookVerifyToken: "verify-me",
    appSecret,
  });
  const httpApp = createHttpApp(app);
  const server = createServer(httpApp);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind test server");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

describe("HTTP webhook and health", () => {
  it("accepts a Streamable HTTP MCP initialize request", async () => {
    await withHttp(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "http-test", version: "1.0.0" },
          },
        }),
      });
      const body = (await response.json()) as {
        result?: { serverInfo?: { name?: string } };
        error?: { message?: string; data?: string };
      };
      expect(response.status, JSON.stringify(body)).toBe(200);
      expect(body.result?.serverInfo?.name).toBe("whatsapp-mcp-server");
    });
  });

  it("serves /health", async () => {
    await withHttp(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/health`);
      expect(response.status).toBe(200);
      const body = (await response.json()) as { ok: boolean };
      expect(body.ok).toBe(true);
    });
  });

  it("verifies GET /webhook and stores a signed inbound message", async () => {
    await withHttp(async (baseUrl) => {
      const verify = await fetch(
        `${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42`,
      );
      expect(verify.status).toBe(200);
      expect(await verify.text()).toBe("42");

      const payload = JSON.stringify({
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ profile: { name: "Sample Contact" }, wa_id: "15555550199" }],
                  messages: [
                    {
                      from: "15555550199",
                      id: "wamid.HTTP",
                      timestamp: "1749416383",
                      type: "text",
                      text: { body: "Has my order shipped yet?" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const unsigned = await fetch(`${baseUrl}/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });
      expect(unsigned.status).toBe(401);

      const signed = await fetch(`${baseUrl}/webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Hub-Signature-256": signWebhookBody(payload, "app-secret"),
        },
        body: payload,
      });
      expect(signed.status).toBe(200);
      const body = (await signed.json()) as { stored_messages: number };
      expect(body.stored_messages).toBe(1);
    });
  });
});
