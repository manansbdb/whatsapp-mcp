import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Chat } from "../types.js";
import { AppError } from "../utils/errors.js";
import { chatNameFromFilename } from "../utils/paths.js";
import { slugify } from "../utils/text.js";
import { parseWhatsAppExport } from "./export-parser.js";
import type { JsonStore } from "./store.js";

export interface ImportResult {
  files: Array<{ path: string; chat_id: string; chat_name: string; imported_messages: number }>;
  imported_messages: number;
  imported_chats: number;
}

export async function importExports(options: {
  store: JsonStore;
  dataDir: string;
  filePath?: string;
  selfNames?: string[];
}): Promise<ImportResult> {
  const files = options.filePath
    ? [resolveExplicitExportPath(options.filePath)]
    : await listExportFiles(options.dataDir);

  if (files.length === 0) {
    throw new AppError(
      `No .txt chat exports found in ${options.dataDir}. Export a chat from WhatsApp and place the .txt file there, or pass file_path.`,
      "NO_EXPORTS_FOUND",
      404,
    );
  }

  const imported: ImportResult["files"] = [];
  let importedMessages = 0;

  for (const file of files) {
    const raw = await readFile(file, "utf8");
    const chatName = chatNameFromFilename(file);
    const chatId = `export:${slugify(chatName)}`;
    const parsed = parseWhatsAppExport(raw, {
      chatName,
      chatId,
      selfNames: options.selfNames,
    });
    const chat: Chat = {
      chat_id: chatId,
      name: chatName,
      source: "export",
      message_count: parsed.messages.length,
      unread_count: 0,
    };
    await options.store.upsertChat(chat);
    const inserted = await options.store.upsertMessages(parsed.messages);
    imported.push({
      path: file,
      chat_id: chatId,
      chat_name: chatName,
      imported_messages: inserted,
    });
    importedMessages += inserted;
  }

  return {
    files: imported,
    imported_messages: importedMessages,
    imported_chats: imported.length,
  };
}

function resolveExplicitExportPath(inputPath: string): string {
  const resolved = path.resolve(inputPath);
  if (!resolved.toLowerCase().endsWith(".txt")) {
    throw new AppError("Only official WhatsApp .txt chat exports can be imported.", "INVALID_EXPORT");
  }
  return resolved;
}

async function listExportFiles(dataDir: string): Promise<string[]> {
  try {
    const entries = await readdir(dataDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".txt"))
      .map((entry) => path.join(dataDir, entry.name));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}
