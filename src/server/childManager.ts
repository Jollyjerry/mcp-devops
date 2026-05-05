import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ServerCapabilities, Implementation } from "@modelcontextprotocol/sdk/types.js";

import { env, resolvePersonalAccessToken } from "../config/env.js";
import { createLogger } from "../utils/logger.js";

const logger = createLogger(env.LOG_LEVEL);

export interface ChildHandle {
  client: Client;
  capabilities: ServerCapabilities;
  serverInfo: Implementation | undefined;
  close: () => Promise<void>;
}

export async function startAzureDevopsChild(): Promise<ChildHandle> {
  const personalAccessToken = resolvePersonalAccessToken();

  const args = ["-y", "@azure-devops/mcp", env.ADO_ORG, "--authentication", "pat"];
  if (env.ADO_DOMAINS) {
    const domains = env.ADO_DOMAINS.split(/[\s,]+/).filter(Boolean);
    if (domains.length > 0) args.push("-d", ...domains);
  }

  const childEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === "string") childEnv[k] = v;
  }
  childEnv.PERSONAL_ACCESS_TOKEN = personalAccessToken;
  if (env.ADO_DEFAULT_PROJECT) childEnv.ado_mcp_project = env.ADO_DEFAULT_PROJECT;
  if (env.ADO_DEFAULT_TEAM) childEnv.ado_mcp_team = env.ADO_DEFAULT_TEAM;

  const command = process.platform === "win32" ? "npx.cmd" : "npx";

  const transport = new StdioClientTransport({
    command,
    args,
    env: childEnv,
    stderr: "pipe"
  });

  const client = new Client(
    { name: "mcp-devops-proxy", version: "0.1.0" },
    { capabilities: {} }
  );

  if (transport.stderr) {
    transport.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8").trim();
      if (text) logger.debug("ado-mcp-stderr", { text });
    });
  }

  await client.connect(transport);

  const capabilities = client.getServerCapabilities() ?? {};
  const serverInfo = client.getServerVersion();

  logger.info("Azure DevOps MCP child connected", {
    org: env.ADO_ORG,
    serverInfo,
    capabilities: Object.keys(capabilities)
  });

  return {
    client,
    capabilities,
    serverInfo,
    close: async () => {
      try {
        await client.close();
      } catch (error) {
        logger.warn("Error closing Azure DevOps MCP client", {
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }
  };
}
