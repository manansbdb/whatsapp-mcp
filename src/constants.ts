export const SERVER_NAME = "whatsapp-mcp-server";
export const SERVER_VERSION = "1.0.0";

export const GRAPH_API_VERSION = "v21.0";
export const DEFAULT_GRAPH_BASE_URL = "https://graph.facebook.com";

export const CHARACTER_LIMIT = 25_000;
export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export const HTTP_TIMEOUT_MS = 30_000;
export const HTTP_MAX_RETRIES = 3;
export const HTTP_INITIAL_BACKOFF_MS = 500;
export const HTTP_MAX_BACKOFF_MS = 8_000;

export const DEFAULT_DATA_DIR = "./data";

export const SELF_SENDER_ALIASES = [
  "you",
  "você",
  "voce",
  "tú",
  "tu",
  "yo",
  "eu",
] as const;

export const URGENCY_KEYWORDS = [
  "urgent",
  "urgente",
  "asap",
  "immediately",
  "imediatamente",
  "inmediato",
  "hoje",
  "today",
  "hoy",
  "orçamento",
  "orcamento",
  "presupuesto",
  "quote",
  "quotation",
  "payment",
  "pagamento",
  "pago",
  "invoice",
  "fatura",
  "factura",
  "problema",
  "problem",
  "issue",
  "cancel",
  "cancelar",
  "deadline",
  "prazo",
  "fecha limite",
  "emergency",
  "emergencia",
  "emergência",
  "help",
  "ajuda",
  "ayuda",
  "socorro",
] as const;
