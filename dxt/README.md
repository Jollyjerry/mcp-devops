# Azure DevOps Jollyroom Internal — Claude Desktop DXT

Lokal Claude Desktop-extension som proxar mot det interna `mcp-devops`-backendet (samma server som GA4 ligger på). Allt MCP-trafik stannar på Jollyroom-nätet.

## Konfiguration vid install

| Fält | Exempel |
|------|---------|
| Internal MCP URL | `http://10.201.15.60:3002/mcp` |
| Internal MCP bearer token | `<den delade bearer-tokenen>` |

## Vad du får

Alla verktyg som backendens upstream `@azure-devops/mcp` exponerar för Jollyroom-orgen — work items, pull requests, builds, pipelines, test plans, wiki, m.m. — utan att behöva hårdkoda en lista i extensionen. DXT-proxyn upptäcker dem vid start.

## Felsökning

- **`ADO_INTERNAL_MCP_URL is required`** — fyll i URL:en under extension-inställningarna.
- **`Unauthorized` / 401** — bearer-token saknas eller är fel.
- **Connection refused** — du sitter inte på Jollyroom-nätet/VPN, eller servern är nere. Verifiera med `curl <url>/health`.
