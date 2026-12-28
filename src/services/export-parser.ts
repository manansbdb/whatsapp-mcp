import { SELF_SENDER_ALIASES } from "../constants.js";
import type { Message, MessageDirection } from "../types.js";
import { slugify, stripInvisibleMarks } from "../utils/text.js";

export interface ParsedExport {
  chatName: string;
  messages: Message[];
  dateOrder: "DMY" | "MDY" | "YMD";
}

interface HeaderMatch {
  date: string;
  time: string;
  rest: string;
}

const IOS_HEADER =
  /^\[(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}),?\s+(?:às|as|at|a las|um)?\s*(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?\s*[Mm]\.?)?)\]\s+(.*)$/;

const ANDROID_HEADER =
  /^(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}),?\s+(?:às|as|at|a las|um)?\s*(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?\s*[Mm]\.?)?)\s+-\s+(.*)$/;

const SYSTEM_HINTS = [
  "end-to-end encrypted",
  "messages and calls are",
  "criptografia de ponta a ponta",
  "mensagens e as chamadas",
  "cifrados de extremo a extremo",
  "mensajes y las llamadas",
  "created group",
  "criou o grupo",
  "creo el grupo",
  "added",
  "adicionou",
  "anadio",
  "añadió",
  "left",
  "saiu",
  "salio",
  "salió",
  "changed the subject",
  "mudou o assunto",
  "cambio el asunto",
  "cambió el asunto",
  "security code",
  "codigo de seguranca",
  "código de segurança",
  "codigo de seguridad",
  "código de seguridad",
  "this message was deleted",
  "mensagem apagada",
  "esta mensagem foi apagada",
  "se elimino este mensaje",
  "se eliminó este mensaje",
  "missed voice call",
  "missed video call",
  "chamada de voz perdida",
  "llamada de voz perdida",
];

export function parseWhatsAppExport(
  raw: string,
  options: { chatName: string; chatId?: string; selfNames?: string[] } ,
): ParsedExport {
  const text = stripInvisibleMarks(raw).replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/);
  const headers = lines
    .map((line) => matchHeader(line))
    .filter((header): header is HeaderMatch => header !== undefined);
  const dateOrder = detectDateOrder(headers.map((header) => header.date));
  const chatId = options.chatId ?? `export:${slugify(options.chatName)}`;
  const selfNames = new Set(
    [...SELF_SENDER_ALIASES, ...(options.selfNames ?? [])].map((name) => name.toLowerCase()),
  );

  const messages: Message[] = [];
  let current: Message | undefined;
  let index = 0;

  for (const originalLine of lines) {
    const line = stripInvisibleMarks(originalLine);
    const header = matchHeader(line);
    if (!header) {
      if (current) {
        current.body = current.body.length > 0 ? `${current.body}\n${originalLine}` : originalLine;
      }
      continue;
    }

    if (current) {
      messages.push(current);
    }

    const timestamp = toIsoTimestamp(header.date, header.time, dateOrder);
    const parsedBody = splitSenderAndBody(header.rest);
    const direction = classifyDirection(parsedBody.sender, parsedBody.body, options.chatName, selfNames);
    index += 1;
    current = {
      message_id: `${chatId}:${timestamp}:${index}`,
      chat_id: chatId,
      sender: parsedBody.sender,
      body: parsedBody.body,
      timestamp,
      direction,
      source: "export",
    };
  }

  if (current) {
    messages.push(current);
  }

  return { chatName: options.chatName, messages, dateOrder };
}

function matchHeader(line: string): HeaderMatch | undefined {
  const trimmed = line.trimEnd();
  const ios = IOS_HEADER.exec(trimmed);
  if (ios?.[1] && ios[2] && ios[3] !== undefined) {
    return { date: ios[1], time: ios[2], rest: ios[3] };
  }
  const android = ANDROID_HEADER.exec(trimmed);
  if (android?.[1] && android[2] && android[3] !== undefined) {
    return { date: android[1], time: android[2], rest: android[3] };
  }
  return undefined;
}

function splitSenderAndBody(rest: string): { sender: string; body: string } {
  const separator = rest.indexOf(": ");
  if (separator <= 0 || separator > 80) {
    return { sender: "system", body: rest.trim() };
  }
  const sender = rest.slice(0, separator).replace(/^~\s*/, "").trim();
  const body = rest.slice(separator + 2);
  if (!sender) {
    return { sender: "system", body: rest.trim() };
  }
  return { sender, body };
}

function classifyDirection(
  sender: string,
  body: string,
  chatName: string,
  selfNames: Set<string>,
): MessageDirection {
  if (sender === "system" || looksLikeSystem(body) || looksLikeSystem(`${sender} ${body}`)) {
    if (sender === "system") {
      return "system";
    }
  }
  if (selfNames.has(sender.toLowerCase())) {
    return "outbound";
  }
  if (sender.toLowerCase() === chatName.toLowerCase()) {
    return "inbound";
  }
  return sender === "system" ? "system" : "inbound";
}

function looksLikeSystem(value: string): boolean {
  const normalized = value.toLowerCase();
  return SYSTEM_HINTS.some((hint) => normalized.includes(hint));
}

export function detectDateOrder(dates: string[]): "DMY" | "MDY" | "YMD" {
  let sawDayFirst = false;
  let sawMonthFirst = false;
  for (const date of dates) {
    const parts = date.split(/[./-]/).map((part) => Number.parseInt(part, 10));
    const first = parts[0];
    const second = parts[1];
    if (first === undefined || second === undefined) {
      continue;
    }
    if (first > 31) {
      return "YMD";
    }
    if (first > 12) {
      sawDayFirst = true;
    }
    if (second > 12) {
      sawMonthFirst = true;
    }
  }
  if (sawMonthFirst && !sawDayFirst) {
    return "MDY";
  }
  return "DMY";
}

function toIsoTimestamp(date: string, time: string, order: "DMY" | "MDY" | "YMD"): string {
  const parts = date.split(/[./-]/).map((part) => Number.parseInt(part, 10));
  let year: number;
  let month: number;
  let day: number;
  if (order === "YMD") {
    year = expandYear(parts[0] ?? 1970);
    month = parts[1] ?? 1;
    day = parts[2] ?? 1;
  } else if (order === "MDY") {
    month = parts[0] ?? 1;
    day = parts[1] ?? 1;
    year = expandYear(parts[2] ?? 1970);
  } else {
    day = parts[0] ?? 1;
    month = parts[1] ?? 1;
    year = expandYear(parts[2] ?? 1970);
  }

  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?\s*[Mm]\.?)?$/.exec(time.trim());
  let hour = Number.parseInt(timeMatch?.[1] ?? "0", 10);
  const minute = Number.parseInt(timeMatch?.[2] ?? "0", 10);
  const second = Number.parseInt(timeMatch?.[3] ?? "0", 10);
  const meridiem = timeMatch?.[4]?.replace(/[.\s]/g, "").toUpperCase();
  if (meridiem === "PM" && hour < 12) {
    hour += 12;
  }
  if (meridiem === "AM" && hour === 12) {
    hour = 0;
  }

  const iso = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return iso.toISOString();
}

function expandYear(year: number): number {
  if (year >= 100) {
    return year;
  }
  return year >= 70 ? 1900 + year : 2000 + year;
}
