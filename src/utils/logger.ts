const SECRET_PATTERNS: RegExp[] = [
  /WHATSAPP_ACCESS_TOKEN\s*[:=]\s*\S+/gi,
  /WHATSAPP_APP_SECRET\s*[:=]\s*\S+/gi,
  /WHATSAPP_WEBHOOK_VERIFY_TOKEN\s*[:=]\s*\S+/gi,
  /Bearer\s+[A-Za-z0-9._\-]+/gi,
  /access_token=[^&\s]+/gi,
];

export function redactSecrets(value: string): string {
  let redacted = value;
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, "[REDACTED]");
  }
  return redacted;
}

function write(level: string, message: string, extra?: unknown): void {
  const payload =
    extra === undefined
      ? `[whatsapp-mcp] ${level} ${redactSecrets(message)}`
      : `[whatsapp-mcp] ${level} ${redactSecrets(message)} ${redactSecrets(safeSerialize(extra))}`;
  process.stderr.write(`${payload}\n`);
}

function safeSerialize(extra: unknown): string {
  try {
    return JSON.stringify(extra);
  } catch {
    return "[unserializable]";
  }
}

export const logger = {
  info(message: string, extra?: unknown): void {
    write("INFO", message, extra);
  },
  warn(message: string, extra?: unknown): void {
    write("WARN", message, extra);
  },
  error(message: string, extra?: unknown): void {
    write("ERROR", message, extra);
  },
};
