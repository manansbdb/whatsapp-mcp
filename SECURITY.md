# Security Policy

## Supported versions

Security fixes are applied to the latest release on `main`.

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security reports.

Use GitHub private vulnerability reporting on this repository if it is enabled. If it is not available, contact the maintainer through a private channel listed on the GitHub profile for `manansbdb`, and include:

- A description of the issue and its impact
- Steps to reproduce
- Affected version or commit
- Any suggested fix, if you have one

Do **not** include live access tokens, app secrets, webhook verify tokens, or real chat exports in the report.

We aim to acknowledge reports within 7 days.

## Security defaults in this project

### Human-in-the-loop send lock

Outbound WhatsApp messages are disabled by default:

- `WHATSAPP_ALLOW_SEND` defaults to `false`
- `whatsapp_send_draft` also requires `confirm: true`
- Creating a draft never sends a message

Keep `WHATSAPP_ALLOW_SEND=false` until a human has reviewed the draft recipient and body.

### Webhook HMAC-SHA256 verification

When `WHATSAPP_APP_SECRET` is set, `POST /webhook` requires a valid `X-Hub-Signature-256` header:

1. Read the **raw** request body bytes. Do not re-serialize JSON before hashing.
2. Compute `HMAC-SHA256(app_secret, raw_body)` and hex-encode the digest.
3. Compare it to the header value after the `sha256=` prefix using a timing-safe equality check.
4. Reject the request if the header is missing, malformed, or does not match.

`GET /webhook` verification compares `hub.verify_token` with `WHATSAPP_WEBHOOK_VERIFY_TOKEN` and returns `hub.challenge` only on success.

Always set `WHATSAPP_APP_SECRET` in any deployment that receives Meta webhooks.

### Secret handling

- Access tokens, app secrets, and webhook verify tokens are loaded from environment variables.
- Status tools and resources report only boolean configuration flags, never secret values.
- Logs redact `Authorization: Bearer …`, access tokens, app secrets, and webhook verify tokens.
- `.env` is gitignored. Use `.env.example` as a template and never commit real credentials.

### Local-first data

Message data is stored locally in `WHATSAPP_DATA_DIR`. This project does not include telemetry. Treat exported chats and the local store as personal data under GDPR, LGPD, and similar laws.

### Official APIs only

This server talks to Meta only through the official WhatsApp Business Cloud API (Graph API) and reads user-provided official `.txt` chat exports. It does not implement unofficial WhatsApp Web automation or private protocols.

## Hardening checklist for operators

- Bind HTTP mode to `127.0.0.1` unless you intentionally expose it behind TLS and access control
- Set `WHATSAPP_APP_SECRET` before accepting webhook traffic
- Keep `WHATSAPP_ALLOW_SEND=false` unless sending is required
- Restrict filesystem permissions on `WHATSAPP_DATA_DIR`
- Rotate tokens if they may have been exposed
