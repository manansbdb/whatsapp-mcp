import path from "node:path";
import {
  DEFAULT_DATA_DIR,
  DEFAULT_GRAPH_BASE_URL,
  GRAPH_API_VERSION,
} from "./constants.js";

export interface AppConfig {
  demo: boolean;
  dataDir: string;
  accessToken?: string;
  phoneNumberId?: string;
  businessAccountId?: string;
  webhookVerifyToken?: string;
  appSecret?: string;
  allowSend: boolean;
  graphBaseUrl: string;
  graphApiVersion: string;
  httpHost: string;
  httpPort: number;
  selfNames: string[];
}

function readFlag(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}

function readOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  argv: string[] = process.argv.slice(2),
): AppConfig {
  const demo = argv.includes("--demo") || readFlag(env.WHATSAPP_DEMO);
  const dataDir = path.resolve(env.WHATSAPP_DATA_DIR?.trim() || DEFAULT_DATA_DIR);
  const portRaw = env.PORT?.trim();
  const parsedPort = portRaw ? Number.parseInt(portRaw, 10) : 3000;

  return {
    demo,
    dataDir,
    accessToken: readOptional(env.WHATSAPP_ACCESS_TOKEN),
    phoneNumberId: readOptional(env.WHATSAPP_PHONE_NUMBER_ID),
    businessAccountId: readOptional(env.WHATSAPP_BUSINESS_ACCOUNT_ID),
    webhookVerifyToken: readOptional(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
    appSecret: readOptional(env.WHATSAPP_APP_SECRET),
    allowSend: readFlag(env.WHATSAPP_ALLOW_SEND),
    graphBaseUrl: (env.WHATSAPP_GRAPH_BASE_URL?.trim() || DEFAULT_GRAPH_BASE_URL).replace(
      /\/$/,
      "",
    ),
    graphApiVersion: GRAPH_API_VERSION,
    httpHost: env.HOST?.trim() || "127.0.0.1",
    httpPort: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
    selfNames: (env.WHATSAPP_SELF_NAMES ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0),
  };
}

export function isCloudConfigured(config: AppConfig): boolean {
  return Boolean(config.accessToken && config.phoneNumberId);
}

export function publicConfigView(config: AppConfig): Record<string, boolean | string | number> {
  return {
    demo: config.demo,
    data_dir: config.dataDir,
    allow_send: config.allowSend,
    cloud_configured: isCloudConfigured(config),
    webhook_verify_configured: Boolean(config.webhookVerifyToken),
    webhook_signature_configured: Boolean(config.appSecret),
    business_account_configured: Boolean(config.businessAccountId),
    graph_api_version: config.graphApiVersion,
    http_port: config.httpPort,
  };
}
