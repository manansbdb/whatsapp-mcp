# Contributing

Thanks for helping improve `whatsapp-mcp-server`.

## How to contribute

1. Fork the repository and create a branch from `main`.
2. Install dependencies and run the test suite before opening a pull request:

```bash
npm ci
npm run build
npm test
```

3. Keep changes focused. Add or update tests for behavior changes.
4. Do not commit `.env`, access tokens, app secrets, webhook verify tokens, or real chat exports.
5. Open a pull request that explains the problem, the change, and how it was tested.

## Development notes

- Node.js 18 or newer is required.
- TypeScript `strict` mode is enabled. Do not introduce `any`.
- MCP tools must keep the `whatsapp_` prefix, `registerTool()` / `registerResource()`, and the send safety lock.
- Sending must remain disabled unless `WHATSAPP_ALLOW_SEND=true` **and** the caller passes `confirm: true`.
- Use only official WhatsApp Cloud API endpoints and official `.txt` chat exports. Do not add unofficial WhatsApp Web automation.

## Demo and fixtures

Demo chats and test fixtures must use fictional names and reserved fictional phone numbers such as `15555550100`–`15555550199`. Do not add real personal data.

## License of contributions

By submitting a contribution, you agree that it is licensed under the MIT License in [`LICENSE`](LICENSE), the same license as this project.

Copyright remains with the respective authors. The project copyright holder is `manansbdb`.
