import { describe, expect, it } from "vitest";
import type { AppConfig } from "../../src/config.js";
import { GraphClient } from "../../src/services/graph-client.js";
import { HttpClient } from "../../src/utils/http-client.js";

const config: AppConfig = {
  demo: false,
  dataDir: "./data",
  accessToken: "test-token",
  phoneNumberId: "123456",
  businessAccountId: "999",
  allowSend: true,
  graphBaseUrl: "https://graph.example",
  graphApiVersion: "v21.0",
  httpHost: "127.0.0.1",
  httpPort: 3000,
  selfNames: [],
};

describe("Meta Graph API client", () => {
  it("sends a text message to Graph API v21.0 and returns the message id", async () => {
    const fetchImpl: typeof fetch = async (input, init) => {
      expect(String(input)).toBe("https://graph.example/v21.0/123456/messages");
      expect(init?.method).toBe("POST");
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer test-token");
      return new Response(JSON.stringify({ messages: [{ id: "wamid.SENT" }] }), { status: 200 });
    };
    const client = new GraphClient(config, new HttpClient({ fetchImpl, sleep: async () => undefined }));
    const result = await client.sendTextMessage({ to: "15551234567", body: "Hello" });
    expect(result.messageId).toBe("wamid.SENT");
  });

  it("maps authentication failures without echoing the token", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify({ error: { message: "Invalid OAuth access token" } }), { status: 401 });
    const client = new GraphClient(config, new HttpClient({ fetchImpl, sleep: async () => undefined }));
    await expect(client.listTemplates()).rejects.toThrow(/authentication failed/i);
    await expect(client.listTemplates()).rejects.not.toThrow(/test-token/);
  });
});
