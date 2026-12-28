import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectDateOrder, parseWhatsAppExport } from "../../src/services/export-parser.js";

const fixtures = path.resolve("tests/fixtures");

describe("WhatsApp export parser", () => {
  it("parses iOS PT exports with multiline messages and system notices", async () => {
    const raw = await readFile(path.join(fixtures, "ios-pt.txt"), "utf8");
    const parsed = parseWhatsAppExport(raw, { chatName: "Maria Silva", selfNames: ["Você"] });

    expect(parsed.messages).toHaveLength(3);
    expect(parsed.messages[0]?.sender).toBe("Maria Silva");
    expect(parsed.messages[0]?.direction).toBe("inbound");
    expect(parsed.messages[0]?.body).toContain("orçamento");
    expect(parsed.messages[0]?.body).toContain("Pode ser hoje?");
    expect(parsed.messages[1]?.direction).toBe("outbound");
    expect(parsed.messages[2]?.direction).toBe("system");
    expect(parsed.messages[2]?.body).toMatch(/criptografia de ponta a ponta/i);
  });

  it("parses Android EN exports with multiline messages and system notices", async () => {
    const raw = await readFile(path.join(fixtures, "android-en.txt"), "utf8");
    const parsed = parseWhatsAppExport(raw, { chatName: "Alex Chen" });

    expect(parsed.messages).toHaveLength(3);
    expect(parsed.messages[0]?.body).toContain("second line");
    expect(parsed.messages[1]?.sender).toBe("You");
    expect(parsed.messages[1]?.direction).toBe("outbound");
    expect(parsed.messages[2]?.direction).toBe("system");
    expect(parsed.messages[2]?.body).toMatch(/end-to-end encrypted/i);
  });

  it("parses US MM/DD/YY 12-hour Android exports and Spanish system messages", async () => {
    const raw = await readFile(path.join(fixtures, "android-es-us.txt"), "utf8");
    const parsed = parseWhatsAppExport(raw, { chatName: "Lucia", selfNames: ["Tú"] });

    expect(parsed.dateOrder).toBe("MDY");
    expect(parsed.messages[0]?.timestamp.startsWith("2024-03-15T14:30:00")).toBe(true);
    expect(parsed.messages[0]?.body).toContain("pago hoy");
    expect(parsed.messages[1]?.direction).toBe("outbound");
    expect(parsed.messages[2]?.direction).toBe("system");
    expect(parsed.messages[2]?.body).toMatch(/cifrados de extremo a extremo/i);
  });

  it("detects day-first dates when a day is greater than 12", () => {
    expect(detectDateOrder(["15/03/2024", "16/03/2024"])).toBe("DMY");
    expect(detectDateOrder(["03/15/24"])).toBe("MDY");
  });

  it("strips iOS left-to-right marks before system lines", () => {
    const raw = "\u200E[15/03/2024, 09:00:00] Messages and calls are end-to-end encrypted.";
    const parsed = parseWhatsAppExport(raw, { chatName: "Test" });
    expect(parsed.messages).toHaveLength(1);
    expect(parsed.messages[0]?.direction).toBe("system");
  });
});
