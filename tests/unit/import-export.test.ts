import { copyFile, mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createTestApp } from "../helpers.js";

describe("offline export import", () => {
  it("imports an official txt export into the local store", async () => {
    const dataDir = await mkdtemp(path.join(os.tmpdir(), "whatsapp-import-"));
    const target = path.join(dataDir, "WhatsApp Chat with Alex Chen.txt");
    await copyFile(path.resolve("tests/fixtures/android-en.txt"), target);
    const { app } = await createTestApp({ demo: false, dataDir });
    const result = await app.importExport();
    expect(result.imported_chats).toBe(1);
    expect(result.imported_messages).toBe(3);
    const chats = app.listChats(10, 0);
    expect(chats.chats[0]?.name).toBe("Alex Chen");
    const search = app.search({ query: "austin" }, 10, 0);
    expect(search.hits.length).toBeGreaterThan(0);
  });
});
