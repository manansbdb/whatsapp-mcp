export type MessageDirection = "inbound" | "outbound" | "system";
export type DraftStatus = "pending" | "sent" | "discarded";
export type DataSource = "demo" | "export" | "cloud";
export type ServerMode = "demo" | "cloud" | "offline" | "hybrid";

export interface Chat {
  chat_id: string;
  name: string;
  source: DataSource;
  phone?: string;
  last_message_at?: string;
  last_message_preview?: string;
  message_count: number;
  unread_count: number;
}

export interface Message {
  message_id: string;
  chat_id: string;
  sender: string;
  body: string;
  timestamp: string;
  direction: MessageDirection;
  source: DataSource;
  reply_to_message_id?: string;
}

export interface Draft {
  draft_id: string;
  chat_id: string;
  recipient: string;
  body: string;
  reply_to_message_id?: string;
  created_at: string;
  updated_at: string;
  status: DraftStatus;
  sent_at?: string;
  sent_message_id?: string;
}

export interface Template {
  name: string;
  language: string;
  status: string;
  category?: string;
  body?: string;
}

export interface Pagination {
  total: number;
  count: number;
  limit: number;
  offset: number;
  has_more: boolean;
  next_offset?: number;
}

export interface SearchHit {
  message: Message;
  chat_name: string;
  snippet: string;
}

export interface TriageItem {
  chat_id: string;
  chat_name: string;
  priority_score: number;
  reasons: string[];
  unanswered: boolean;
  has_question: boolean;
  urgency_keywords: string[];
  wait_seconds: number;
  last_inbound_at?: string;
  last_message_preview?: string;
  last_sender?: string;
}

export interface AppStatus {
  ok: true;
  mode: ServerMode;
  demo: boolean;
  allow_send: boolean;
  cloud_configured: boolean;
  webhook_configured: boolean;
  data_dir: string;
  chat_count: number;
  message_count: number;
  pending_draft_count: number;
  graph_api_version: string;
}

export interface StoreSnapshot {
  chats: Chat[];
  messages: Message[];
  drafts: Draft[];
  templates: Template[];
}
