// Smoke test: connects to a Streamable HTTP MCP endpoint and lists tools.
// Usage: npx tsx src/scripts/verifyRemoteMcp.ts [https://host/mcp]
//        npx tsx src/scripts/verifyRemoteMcp.ts http://127.0.0.1:3000/mcp

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = process.argv[2] ?? "http://127.0.0.1:3000/mcp";
const token = process.env.MCP_AUTH_TOKEN;

async function main() {
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: token
      ? { headers: { Authorization: `Bearer ${token}` } }
      : undefined
  });

  const client = new Client(
    { name: "mcp-devops-verify", version: "0.1.0" },
    { capabilities: {} }
  );

  await client.connect(transport);
  const info = client.getServerVersion();
  const caps = client.getServerCapabilities();
  console.log("Connected:", info, "capabilities:", Object.keys(caps ?? {}));

  const tools = await client.listTools({});
  console.log(`Tools (${tools.tools.length}):`);
  for (const tool of tools.tools.slice(0, 20)) {
    console.log(` - ${tool.name}: ${tool.description?.slice(0, 80) ?? ""}`);
  }

  await client.close();
}

main().catch((error) => {
  console.error("verifyRemoteMcp failed:", error);
  process.exit(1);
});
