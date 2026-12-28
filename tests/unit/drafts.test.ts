import { describe, expect, it } from "vitest";
import { createTestApp } from "../helpers.js";

describe("draft lifecycle and safety lock", () => {
  it("creates, lists, and discards a pending draft without sending", async () => {
    const { app } = await createTestApp();
    const draft = await app.drafts.create({
      chat_id: "demo:maria-silva",
      body: "Olá Maria, segue o orçamento.",
    });
    expect(draft.status).toBe("pending");
    expect(app.listDrafts("pending").drafts).toHaveLength(1);

    const discarded = await app.drafts.discard(draft.draft_id);
    expect(discarded.status).toBe("discarded");
  });

  it("blocks send when WHATSAPP_ALLOW_SEND is false", async () => {
    const { app } = await createTestApp({ allowSend: false });
    const draft = await app.drafts.create({
      chat_id: "demo:joao-urgente",
      body: "Sending the quote now.",
    });
    await expect(app.drafts.send(draft.draft_id, true)).rejects.toThrow(/WHATSAPP_ALLOW_SEND=true/);
    expect(app.store.findDraft(draft.draft_id)?.status).toBe("pending");
  });

  it("blocks send without confirm: true even when sending is allowed", async () => {
    const { app } = await createTestApp({ allowSend: true });
    const draft = await app.drafts.create({
      chat_id: "demo:joao-urgente",
      body: "Sending the quote now.",
    });
    await expect(app.drafts.send(draft.draft_id, false)).rejects.toThrow(/confirm: true/);
  });

  it("sends locally in demo mode only after allow_send and confirm", async () => {
    const { app } = await createTestApp({ allowSend: true, demo: true });
    const draft = await app.drafts.create({
      chat_id: "demo:joao-urgente",
      body: "Quote attached in the next message.",
    });
    const result = await app.drafts.send(draft.draft_id, true);
    expect(result.draft.status).toBe("sent");
    expect(result.message.direction).toBe("outbound");
    const messages = app.store.messagesForChat("demo:joao-urgente");
    expect(messages.at(-1)?.body).toBe("Quote attached in the next message.");
  });
});
