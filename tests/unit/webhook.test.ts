import { describe, expect, it } from "vitest";
import {
  extractInboundMessages,
  signWebhookBody,
  verifyWebhookChallenge,
  verifyWebhookSignature,
} from "../../src/services/webhook.js";

describe("webhook verification", () => {
  it("returns the challenge when the verify token matches", () => {
    const challenge = verifyWebhookChallenge(
      { mode: "subscribe", token: "secret-token", challenge: "1158201444" },
      "secret-token",
    );
    expect(challenge).toBe("1158201444");
  });

  it("rejects a mismatched verify token", () => {
    expect(() =>
      verifyWebhookChallenge(
        { mode: "subscribe", token: "wrong", challenge: "1" },
        "secret-token",
      ),
    ).toThrow(/verification failed/i);
  });

  it("accepts a valid HMAC-SHA256 signature and rejects a bad one", () => {
    const body = Buffer.from('{"object":"whatsapp_business_account"}');
    const secret = "app-secret";
    const signature = signWebhookBody(body, secret);
    expect(() => verifyWebhookSignature(body, signature, secret)).not.toThrow();
    expect(() => verifyWebhookSignature(body, "sha256=deadbeef", secret)).toThrow(/signature/i);
  });

  it("extracts inbound text messages from a Cloud API payload", () => {
    const extracted = extractInboundMessages({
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
                    id: "wamid.TEST",
                    timestamp: "1749416383",
                    type: "text",
                    text: { body: "Does it come in another color?" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(extracted.messages).toHaveLength(1);
    expect(extracted.messages[0]?.body).toBe("Does it come in another color?");
    expect(extracted.chats[0]?.chat_id).toBe("cloud:15555550199");
  });
});
