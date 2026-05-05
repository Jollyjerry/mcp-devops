import { Server } from "@modelcontextprotocol/sdk/server/index.js";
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

import type { ChildHandle } from "./childManager.js";

export function createProxyServer(child: ChildHandle): Server {
  const server = new Server(
    {
      name: "mcp-devops",
      version: "0.1.0"
    },
    {
      capabilities: child.capabilities
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async (request) => {
    return await child.client.listTools(request.params);
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    return await child.client.callTool(request.params);
  });

  if (child.capabilities.resources) {
    server.setRequestHandler(ListResourcesRequestSchema, async (request) => {
      return await child.client.listResources(request.params);
    });
    server.setRequestHandler(ListResourceTemplatesRequestSchema, async (request) => {
      return await child.client.listResourceTemplates(request.params);
    });
    server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      return await child.client.readResource(request.params);
    });
  }

  if (child.capabilities.prompts) {
    server.setRequestHandler(ListPromptsRequestSchema, async (request) => {
      return await child.client.listPrompts(request.params);
    });
    server.setRequestHandler(GetPromptRequestSchema, async (request) => {
      return await child.client.getPrompt(request.params);
    });
  }

  if (child.capabilities.completions) {
    server.setRequestHandler(CompleteRequestSchema, async (request) => {
      return await child.client.complete(request.params);
    });
  }

  return server;
}
