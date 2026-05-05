// DXT proxy: stdio MCP server (towards Claude Desktop) ←→ Streamable HTTP MCP client (towards mcp-devops backend).
//
// Discovers upstream capabilities at startup and forwards tool/resource/prompt requests transparently.
// One bundled file per Node 20+, no external runtime deps beyond what esbuild bundles.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  CompleteRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema
} from "@modelcontextprotocol/sdk/types.js";

const INTERNAL_MCP_URL = process.env.ADO_INTERNAL_MCP_URL?.trim();
const INTERNAL_MCP_AUTH_TOKEN = process.env.ADO_INTERNAL_MCP_AUTH_TOKEN?.trim();

if (!INTERNAL_MCP_URL) {
  throw new Error("ADO_INTERNAL_MCP_URL is required for the Azure DevOps DXT proxy.");
}

function normalizeMcpUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  if (!url.pathname || url.pathname === "/") {
    url.pathname = "/mcp";
    return url;
  }
  if (!url.pathname.endsWith("/mcp")) {
    url.pathname = `${url.pathname.replace(/\/$/, "")}/mcp`;
  }
  return url;
}

function makeTransport() {
  const headers = INTERNAL_MCP_AUTH_TOKEN
    ? { Authorization: `Bearer ${INTERNAL_MCP_AUTH_TOKEN}` }
    : undefined;
  return new StreamableHTTPClientTransport(normalizeMcpUrl(INTERNAL_MCP_URL!), {
    requestInit: headers ? { headers } : undefined
  });
}

let activeClient: Client | null = null;
let activeTransport: StreamableHTTPClientTransport | null = null;
let connectingPromise: Promise<Client> | null = null;

async function ensureConnected(): Promise<Client> {
  if (activeClient) return activeClient;
  if (connectingPromise) return connectingPromise;
  connectingPromise = (async () => {
    const transport = makeTransport();
    const client = new Client(
      { name: "ado-jollyroom-internal-dxt", version: "0.1.0" },
      { capabilities: {} }
    );
    await client.connect(transport);
    activeClient = client;
    activeTransport = transport;
    return client;
  })();
  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}

async function reconnect(): Promise<Client> {
  const oldTransport = activeTransport;
  activeClient = null;
  activeTransport = null;
  if (oldTransport) {
    try { await oldTransport.close(); } catch { /* ignore */ }
  }
  return ensureConnected();
}

function isSessionLostError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /no valid session id|session not found|invalid session|HTTP 4\d\d/i.test(message);
}

async function withReconnect<T>(call: (client: Client) => Promise<T>): Promise<T> {
  let client = await ensureConnected();
  try {
    return await call(client);
  } catch (error) {
    if (!isSessionLostError(error)) throw error;
    console.error(`[ado-dxt] backend session lost (${error instanceof Error ? error.message : "unknown"}), reconnecting...`);
    client = await reconnect();
    return await call(client);
  }
}

async function main() {
  const client = await ensureConnected();
  const capabilities = client.getServerCapabilities() ?? {};
  const upstreamInfo = client.getServerVersion();

  const server = new Server(
    { name: "ado-jollyroom-internal", version: "0.1.0" },
    { capabilities }
  );

  server.setRequestHandler(ListToolsRequestSchema, (req) =>
    withReconnect((c) => c.listTools(req.params))
  );
  server.setRequestHandler(CallToolRequestSchema, (req) =>
    withReconnect((c) => c.callTool(req.params))
  );

  if (capabilities.resources) {
    server.setRequestHandler(ListResourcesRequestSchema, (req) =>
      withReconnect((c) => c.listResources(req.params))
    );
    server.setRequestHandler(ListResourceTemplatesRequestSchema, (req) =>
      withReconnect((c) => c.listResourceTemplates(req.params))
    );
    server.setRequestHandler(ReadResourceRequestSchema, (req) =>
      withReconnect((c) => c.readResource(req.params))
    );
  }

  if (capabilities.prompts) {
    server.setRequestHandler(ListPromptsRequestSchema, (req) =>
      withReconnect((c) => c.listPrompts(req.params))
    );
    server.setRequestHandler(GetPromptRequestSchema, (req) =>
      withReconnect((c) => c.getPrompt(req.params))
    );
  }

  if (capabilities.completions) {
    server.setRequestHandler(CompleteRequestSchema, (req) =>
      withReconnect((c) => c.complete(req.params))
    );
  }

  const stdioTransport = new StdioServerTransport();
  await server.connect(stdioTransport);
  console.error(
    `ado-jollyroom-internal DXT proxy connected to ${normalizeMcpUrl(INTERNAL_MCP_URL!).toString()} ` +
      `(upstream=${upstreamInfo?.name ?? "?"} ${upstreamInfo?.version ?? "?"})`
  );

  const shutdown = async () => {
    try { await server.close(); } catch { /* ignore */ }
    if (activeTransport) {
      try { await activeTransport.close(); } catch { /* ignore */ }
    }
  };
  process.on("SIGINT", () => { void shutdown().finally(() => process.exit(0)); });
  process.on("SIGTERM", () => { void shutdown().finally(() => process.exit(0)); });
}

main().catch((error) => {
  console.error("Fatal DXT proxy error", error);
  process.exit(1);
});
