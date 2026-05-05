import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { env } from "./config/env.js";
import { startAzureDevopsChild } from "./server/childManager.js";
import { createProxyServer } from "./server/proxyServer.js";
import { startHttpServer } from "./server/httpServer.js";

async function main() {
  const args = new Set(process.argv.slice(2));
  const mode = args.has("--http") ? "http" : env.MCP_MODE;

  if (mode === "http") {
    await startHttpServer();
    return;
  }

  const child = await startAzureDevopsChild();
  const server = createProxyServer(child);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`mcp-devops MCP server running on stdio (org=${env.ADO_ORG})`);

  const shutdown = async () => {
    try { await server.close(); } catch {}
    try { await child.close(); } catch {}
  };
  process.on("SIGINT", () => { void shutdown().finally(() => process.exit(0)); });
  process.on("SIGTERM", () => { void shutdown().finally(() => process.exit(0)); });
}

main().catch((error) => {
  console.error("Fatal MCP server error", error);
  process.exit(1);
});
