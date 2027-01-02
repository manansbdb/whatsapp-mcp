<p align="center">
  <img src="assets/banner.svg" alt="whatsapp-mcp-server banner" width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MCP-stdio%20%2B%20HTTP-6E56CF?style=for-the-badge" alt="MCP" />
  <img src="https://img.shields.io/badge/WhatsApp-Cloud%20API%20v21.0-25D366?style=for-the-badge" alt="WhatsApp Cloud API" />
  <img src="https://img.shields.io/badge/Safety--First-Drafts-0B3D2E?style=for-the-badge" alt="Safety-First Drafts" />
  <a href=".github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/manansbdb/whatsapp-mcp/ci.yml?branch=main&label=CI&style=for-the-badge" alt="CI" /></a>
</p>

# whatsapp-mcp-server

Safety-first MCP server for WhatsApp inbox triage, full-text search, and human-in-the-loop drafting.

Servidor MCP com foco em triagem da caixa de entrada do WhatsApp, busca em texto completo e rascunhos com revisão humana.

This project uses **only official, ToS-safe paths**:

- Meta **WhatsApp Business Cloud API** (bring your own key)
- Official **WhatsApp `.txt` chat exports** (works for personal WhatsApp, fully offline)
- Built-in **demo mode** with bilingual sample chats

It does **not** use unofficial WhatsApp Web automation, QR-session hijacking, or ban-risk clients.

---

## Legal notice / Aviso legal

**English**

This is an independent open-source project. It is **not affiliated with, endorsed by, or sponsored by** Meta Platforms, Inc. or WhatsApp LLC. WhatsApp, Meta, and related marks belong to their respective owners.

This software uses **only**:

- the official Meta **WhatsApp Business Cloud API**, subject to Meta's Terms of Service and Business Messaging Policy
- the user's own official exported `.txt` chat files

It does not scrape WhatsApp, reverse-engineer private protocols, or automate unofficial clients.

Drafting is **safety-first**: `WHATSAPP_ALLOW_SEND=false` by default, and sending also requires `confirm: true`.

The design is **local-first** and **GDPR & LGPD friendly**: there is zero telemetry, and the user controls all message data in `WHATSAPP_DATA_DIR`.

**Português**

Este é um projeto open-source independente. **Não é afiliado, endossado nem patrocinado** pela Meta Platforms, Inc. nem pela WhatsApp LLC. WhatsApp, Meta e marcas relacionadas pertencem aos seus respectivos donos.

Este software usa **somente**:

- a **API oficial WhatsApp Business Cloud** da Meta, sujeita aos Termos de Serviço e à Política de Mensagens Comerciais da Meta
- os arquivos `.txt` oficiais exportados pelo próprio usuário

Não faz scraping do WhatsApp, não faz engenharia reversa de protocolos privados e não automatiza clientes não oficiais.

Os rascunhos seguem o modelo **safety-first**: `WHATSAPP_ALLOW_SEND=false` por padrão, e o envio também exige `confirm: true`.

O desenho é **local-first** e **adequado à GDPR e à LGPD**: não há telemetria, e o usuário controla todos os dados de mensagens em `WHATSAPP_DATA_DIR`.

See also [`SECURITY.md`](SECURITY.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

## What it does / O que faz

**English**

- Sync inbound Cloud API messages through a built-in webhook (`GET/POST /webhook`)
- Import official iOS/Android chat exports, including multiline and EN/PT/ES system messages
- Search every stored chat with case-insensitive, diacritic-normalized matching (`orcamento` finds `orçamento`)
- Rank chats that need attention: unanswered inbound messages, questions, urgency keywords, and wait time
- Create reviewable drafts; sending stays locked unless a human enables it

**Português**

- Recebe mensagens da Cloud API pelo webhook embutido (`GET/POST /webhook`)
- Importa exports oficiais `.txt` do iOS/Android, inclusive mensagens multilinha e avisos de sistema em EN/PT/ES
- Busca em todos os chats, ignorando maiúsculas e acentos (`orcamento` encontra `orçamento`)
- Prioriza conversas pendentes: mensagens sem resposta, perguntas, palavras de urgência e tempo de espera
- Cria rascunhos revisáveis; o envio permanece bloqueado até uma pessoa autorizar

---

## Architecture / Arquitetura

```mermaid
flowchart LR
  accTitle: whatsapp-mcp architecture
  accDescr: Demo mode, official exports and the Meta Cloud API feed a local store; search, triage and a draft queue are exposed over stdio and Streamable HTTP, and sending only happens when explicitly allowed and confirmed.
  subgraph Inputs
    Demo["Demo mode<br/>WHATSAPP_DEMO / --demo"]
    Export["Official .txt export"]
    Cloud["Meta Cloud API<br/>BYOK"]
    Hook["Webhook<br/>HMAC-SHA256"]
  end

  subgraph Core["whatsapp-mcp-server"]
    Store["Local JSON / NDJSON store<br/>WHATSAPP_DATA_DIR"]
    Search["Full-text search"]
    Triage["Inbox triage"]
    Drafts["Draft queue<br/>pending / sent / discarded"]
    Safety{"WHATSAPP_ALLOW_SEND<br/>AND confirm: true"}
  end

  subgraph MCP
    Stdio["stdio transport"]
    HTTP["Streamable HTTP /mcp"]
  end

  Demo --> Store
  Export --> Store
  Cloud --> Hook --> Store
  Store --> Search
  Store --> Triage
  Store --> Drafts --> Safety
  Safety -->|approved| Cloud
  Search --> Stdio
  Triage --> Stdio
  Drafts --> Stdio
  Search --> HTTP
  Triage --> HTTP
  Drafts --> HTTP

  classDef input fill:#0ea5e9,stroke:#0369a1,color:#fff
  classDef core fill:#8b5cf6,stroke:#6d28d9,color:#fff
  classDef guard fill:#ef4444,stroke:#b91c1c,color:#fff
  classDef out fill:#22c55e,stroke:#15803d,color:#fff
  class Demo,Export,Cloud,Hook input
  class Store,Search,Triage,Drafts core
  class Safety guard
  class Stdio,HTTP out
```

---

## Safety-first draft flow / Fluxo seguro de rascunhos

1. The agent calls `whatsapp_create_draft` with a proposed reply.
2. The draft is stored as `pending` with `draft_id`, recipient, body, optional `reply_to_message_id`, and timestamp.
3. A human reviews the draft (`whatsapp_list_drafts`).
4. `whatsapp_send_draft` sends **only if both** are true:
   - `WHATSAPP_ALLOW_SEND=true`
   - `confirm: true` in the tool call
5. Otherwise the tool returns an actionable error and **nothing is sent**.

O envio nunca acontece em silêncio. O padrão é `WHATSAPP_ALLOW_SEND=false`.

---

## Install & quick start / Instalação e início rápido

Requires Node.js 18+.

```bash
npx whatsapp-mcp-server --demo
```

From a clone:

```bash
git clone https://github.com/manansbdb/whatsapp-mcp.git
cd whatsapp-mcp
npm install
npm run build
npm test
node dist/index.js --demo
```

### Claude Desktop

```json
{
  "mcpServers": {
    "whatsapp": {
      "command": "npx",
      "args": ["-y", "whatsapp-mcp-server", "--demo"]
    }
  }
}
```

### Cursor

```json
{
  "mcpServers": {
    "whatsapp": {
      "command": "npx",
      "args": ["-y", "whatsapp-mcp-server", "--demo"]
    }
  }
}
```

HTTP mode (MCP + webhook + health):

```bash
npx whatsapp-mcp-server --http --port 3000
```

- MCP: `POST /mcp`
- Health: `GET /health`
- Meta webhook: `GET/POST /webhook`

---

## Demo mode / Modo demo

```bash
WHATSAPP_DEMO=true npx whatsapp-mcp-server
# or
npx whatsapp-mcp-server --demo
```

The sample inbox is bilingual (EN + PT) and includes customers, suppliers, family, urgent quote requests, and unanswered questions. No Meta credentials are required.

A caixa de exemplo é bilíngue e permite testar todas as tools imediatamente.

---

## Offline export import / Importar export oficial

1. In WhatsApp, open a chat → **More** → **Export chat** → **Without media**.
2. Place the `.txt` file in `WHATSAPP_DATA_DIR` (default `./data`).
3. Call `whatsapp_import_export`, optionally with `file_path`.

Supported layouts:

- iOS: `[DD/MM/YYYY, HH:MM:SS] Sender: Message`
- Android: `DD/MM/YYYY, HH:MM - Sender: Message`
- US dates `MM/DD/YY`, 12-hour and 24-hour clocks
- Multiline messages
- System notices in English, Portuguese, and Spanish

Isso funciona no WhatsApp pessoal, offline, sem risco de banimento por automação não oficial.

---

## Meta Cloud API webhook setup / Configurar webhook

1. Create a Meta app with WhatsApp Business Cloud API.
2. Copy `.env.example` and set:
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_BUSINESS_ACCOUNT_ID`
   - `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
   - `WHATSAPP_APP_SECRET`
3. Start HTTP mode: `npx whatsapp-mcp-server --http`
4. Expose `/webhook` over HTTPS (for example with a tunnel) and set the callback URL in the Meta dashboard.
5. Subscribe to the `messages` field.

`GET /webhook` returns `hub.challenge` when the verify token matches.  
`POST /webhook` validates `X-Hub-Signature-256` with HMAC-SHA256 whenever `WHATSAPP_APP_SECRET` is set.

Keep `WHATSAPP_ALLOW_SEND=false` until a human is ready to approve outbound drafts.

---

## MCP tools

| Tool | Purpose |
| --- | --- |
| `whatsapp_get_status` | Mode, safety lock, store counts (never secrets) |
| `whatsapp_list_chats` | Paginated chat list |
| `whatsapp_get_messages` | Paginated transcript for one chat |
| `whatsapp_search_messages` | Diacritic-normalized full-text search |
| `whatsapp_triage_inbox` | Rank chats that need attention |
| `whatsapp_import_export` | Import official `.txt` exports |
| `whatsapp_create_draft` | Store a reviewable draft (does not send) |
| `whatsapp_list_drafts` | List pending / sent / discarded drafts |
| `whatsapp_discard_draft` | Discard a draft |
| `whatsapp_send_draft` | Send only with allow-send + confirm |
| `whatsapp_list_templates` | Demo templates or live Cloud API templates |

Read-only resources: `whatsapp://status`, `whatsapp://triage/summary`.

---

## Environment

See [`.env.example`](.env.example). Tokens, app secrets, and webhook verify tokens are never logged.

---

## Development

```bash
npm ci
npm run build
npm test
```

CI runs the same commands on Node 18, 20, and 22.

---

## License

MIT © 2026 manansbdb. See [`LICENSE`](LICENSE).

---

## SUPPORT

If this project helps you, donations are welcome:

**BTC:** `bc1q0qfnlnxyum9u45stzxe0a7jnhtj4j0usfkqdjw`

Se este projeto for útil, doações são bem-vindas no endereço BTC acima.
