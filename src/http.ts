import "./polyfill.js";
import express, { type Express, type Request, type Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { WhatsAppApp } from "./app.js";
import { createWhatsAppServer } from "./server.js";
import { AppError, toSafeErrorMessage } from "./utils/errors.js";
import { logger } from "./utils/logger.js";
import {
  verifyWebhookChallenge,
  verifyWebhookSignature,
} from "./services/webhook.js";

export function createHttpApp(app: WhatsAppApp): Express {
  const httpApp = express();

  httpApp.get("/health", (_req: Request, res: Response) => {
    const status = app.getStatus();
    res.status(200).json({
      ok: true,
      mode: status.mode,
      allow_send: status.allow_send,
      chat_count: status.chat_count,
    });
  });

  httpApp.get("/webhook", (req: Request, res: Response) => {
    try {
      const challenge = verifyWebhookChallenge(
        {
          mode: firstQuery(req.query["hub.mode"]),
          token: firstQuery(req.query["hub.verify_token"]),
          challenge: firstQuery(req.query["hub.challenge"]),
        },
        app.config.webhookVerifyToken,
      );
      res.status(200).type("text/plain").send(challenge);
    } catch (error) {
      const status = error instanceof AppError ? error.status : 403;
      res.status(status).json({ error: toSafeErrorMessage(error) });
    }
  });

  httpApp.post("/webhook", express.raw({ type: "*/*", limit: "2mb" }), async (req: Request, res: Response) => {
    try {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body ?? ""));
      const signature = headerValue(req.headers["x-hub-signature-256"]);
      verifyWebhookSignature(rawBody, signature, app.config.appSecret);
      const payload: unknown = JSON.parse(rawBody.toString("utf8") || "{}");
      const result = await app.ingestWebhook(payload);
      res.status(200).json({ ok: true, stored_messages: result.stored_messages });
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      logger.warn("Webhook POST rejected", { status });
      res.status(status).json({ error: toSafeErrorMessage(error) });
    }
  });

  httpApp.post("/mcp", express.json({ limit: "2mb" }), async (req: Request, res: Response) => {
    const server = createWhatsAppServer(app);
    try {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      logger.error("MCP HTTP request failed", { message: toSafeErrorMessage(error) });
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  httpApp.get("/mcp", (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed. Use POST /mcp." },
      id: null,
    });
  });

  return httpApp;
}

function firstQuery(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }
  return undefined;
}

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
