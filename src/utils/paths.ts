import path from "node:path";
import { AppError } from "./errors.js";

export function resolveSafeFilePath(inputPath: string, allowedRoots: string[]): string {
  const resolved = path.resolve(inputPath);
  const allowed = allowedRoots.map((root) => path.resolve(root));
  const permitted = allowed.some((root) => resolved === root || resolved.startsWith(`${root}${path.sep}`));
  if (!permitted) {
    throw new AppError(
      `Refusing to read '${inputPath}'. Place export files under WHATSAPP_DATA_DIR or pass a path inside that directory.`,
      "PATH_NOT_ALLOWED",
      403,
    );
  }
  if (!resolved.toLowerCase().endsWith(".txt")) {
    throw new AppError("Only official WhatsApp .txt chat exports can be imported.", "INVALID_EXPORT");
  }
  return resolved;
}

export function chatNameFromFilename(filePath: string): string {
  const base = path.basename(filePath, path.extname(filePath));
  const patterns = [
    /^WhatsApp Chat with\s+/i,
    /^WhatsApp Chat -\s+/i,
    /^Conversa do WhatsApp com\s+/i,
    /^Chat de WhatsApp con\s+/i,
    /^_chat$/i,
  ];
  let name = base;
  for (const pattern of patterns) {
    name = name.replace(pattern, "");
  }
  return name.trim() || "Imported chat";
}
