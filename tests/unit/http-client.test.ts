import { describe, expect, it } from "vitest";
import { HttpClient } from "../../src/utils/http-client.js";

describe("Graph HTTP client retries", () => {
  it("retries 429 and 5xx responses with backoff and then succeeds", async () => {
    const statuses = [429, 503, 200];
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      const status = statuses[calls] ?? 200;
      calls += 1;
      return new Response(JSON.stringify({ ok: status === 200, messages: [{ id: "wamid.1" }] }), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    };

    const client = new HttpClient({
      fetchImpl,
      maxRetries: 3,
      sleep: async () => undefined,
    });
    const response = await client.request<{ ok: boolean }>("https://graph.example/messages", {
      method: "POST",
      body: { hello: "world" },
    });
    expect(response.status).toBe(200);
    expect(calls).toBe(3);
  });

  it("does not retry 400-level errors other than 429", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: { message: "Invalid parameter" } }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    };
    const client = new HttpClient({
      fetchImpl,
      maxRetries: 3,
      sleep: async () => undefined,
    });
    await expect(client.request("https://graph.example/messages")).rejects.toThrow(/Invalid parameter/);
    expect(calls).toBe(1);
  });

  it("retries network errors", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (calls < 3) {
        throw new Error("fetch failed");
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    };
    const client = new HttpClient({
      fetchImpl,
      maxRetries: 3,
      sleep: async () => undefined,
    });
    const response = await client.request<{ data: unknown[] }>("https://graph.example/templates");
    expect(response.data.data).toEqual([]);
    expect(calls).toBe(3);
  });
});
