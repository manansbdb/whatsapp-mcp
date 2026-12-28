import type { AppConfig } from "../config.js";
import type { Template } from "../types.js";
import { AppError } from "../utils/errors.js";
import { HttpClient } from "../utils/http-client.js";

interface GraphSendResponse {
  messages?: Array<{ id?: string }>;
}

interface GraphTemplatesResponse {
  data?: Array<{
    name?: string;
    language?: string;
    status?: string;
    category?: string;
    components?: Array<{ type?: string; text?: string }>;
  }>;
}

export class GraphClient {
  constructor(
    private readonly config: AppConfig,
    private readonly http: HttpClient,
  ) {}

  async sendTextMessage(input: {
    to: string;
    body: string;
    replyToMessageId?: string;
  }): Promise<{ messageId: string }> {
    this.requireSendCredentials();
    const url = `${this.config.graphBaseUrl}/${this.config.graphApiVersion}/${this.config.phoneNumberId}/messages`;
    const payload: Record<string, unknown> = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: input.to,
      type: "text",
      text: { preview_url: false, body: input.body },
    };
    if (input.replyToMessageId) {
      payload.context = { message_id: input.replyToMessageId };
    }

    const response = await this.http.request<GraphSendResponse>(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.config.accessToken}` },
      body: payload,
    });
    const messageId = response.data.messages?.[0]?.id;
    if (!messageId) {
      throw new AppError(
        "WhatsApp Cloud API accepted the request but did not return a message id.",
        "GRAPH_API_ERROR",
        502,
      );
    }
    return { messageId };
  }

  async listTemplates(): Promise<Template[]> {
    if (!this.config.accessToken || !this.config.businessAccountId) {
      throw new AppError(
        "Listing live templates requires WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID.",
        "CLOUD_NOT_CONFIGURED",
      );
    }
    const url = `${this.config.graphBaseUrl}/${this.config.graphApiVersion}/${this.config.businessAccountId}/message_templates`;
    const response = await this.http.request<GraphTemplatesResponse>(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${this.config.accessToken}` },
      query: { limit: 100 },
    });
    return (response.data.data ?? []).map((item) => ({
      name: item.name ?? "unknown",
      language: item.language ?? "unknown",
      status: item.status ?? "UNKNOWN",
      category: item.category,
      body: item.components?.find((component) => component.type === "BODY")?.text,
    }));
  }

  private requireSendCredentials(): void {
    if (!this.config.accessToken || !this.config.phoneNumberId) {
      throw new AppError(
        "Sending through the Cloud API requires WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID.",
        "CLOUD_NOT_CONFIGURED",
      );
    }
  }
}
