import { webcrypto } from "node:crypto";

// Node 18 does not expose Web Crypto on globalThis by default.
// The MCP Streamable HTTP transport calls crypto.randomUUID().
if (typeof globalThis.crypto === "undefined") {
  Object.defineProperty(globalThis, "crypto", {
    value: webcrypto,
    configurable: true,
  });
}
