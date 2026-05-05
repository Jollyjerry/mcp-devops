# mcp-devops

Azure DevOps MCP-gateway. Wrappar Microsofts officiella [`@azure-devops/mcp`](https://github.com/microsoft/azure-devops-mcp) (stdio-only) i ett TypeScript-skal som kan köras både som **lokal stdio-MCP** för Claude Code/VS Code och som **remote Streamable HTTP-MCP** på en delad server (samma mönster som `ga4-mcp-integration`).

Org: `https://dev.azure.com/Jollyroom`

## Hur det fungerar

```
Claude / VS Code
      │
      │  HTTPS /mcp  (Bearer MCP_AUTH_TOKEN)
      ▼
mcp-devops (Express + Streamable HTTP)
      │
      │  stdio JSON-RPC (per process, not per session)
      ▼
@azure-devops/mcp child process  ──►  Azure DevOps REST (PAT auth)
```

En proxy-server bygger varje HTTP-session över en delad MCP `Client` som är ansluten till en (1) långlivad `@azure-devops/mcp`-subprocess. Capabilities rapporterade av barnet vidarebefordras 1:1 till HTTP-klienten. Tools, resources och prompts proxas igenom utan transformation.

## Snabbstart — lokal stdio

1. `npm install`
2. Kopiera `.env.example` → `.env`, fyll i `ADO_PAT` och `ADO_EMAIL`
3. `npm run build`
4. Lägg in i Claude Code MCP-config:

   ```json
   {
     "mcpServers": {
       "ado": {
         "command": "node",
         "args": ["C:\\Projects\\mcp-devops\\dist\\index.js"]
       }
     }
   }
   ```

Eller VS Code-stilen i `.vscode/mcp.json` (redan inkluderat) — den prompar för org och base64-PAT vid start.

## Snabbstart — remote HTTP (lokalt test)

```powershell
$env:MCP_AUTH_TOKEN = "test-secret"
$env:MCP_MODE = "http"
$env:HOST = "127.0.0.1"
$env:PORT = "3001"
npm run build
npm run start:http
```

Verifiera:

```powershell
curl http://127.0.0.1:3001/health
$env:MCP_AUTH_TOKEN = "test-secret"
npx tsx src/scripts/verifyRemoteMcp.ts http://127.0.0.1:3001/mcp
```

## Server-deploy (jersve@10.201.15.60)

Mönstret matchar `ga4-mcp-integration`:

1. På servern: klona repo till `~/apps/mcp-devops`
2. Lägg till en `docker-compose.yml` (kopiera från `docker-compose.example.yml`) med riktiga env-värden
3. Sätt secrets på servern: `ADO_EMAIL`, `ADO_PAT`, `MCP_AUTH_TOKEN`
4. `docker compose up -d --build`
5. Front:a med Cloudflare Tunnel/Caddy/Nginx på samma sätt som GA4-tjänsten

`npm run ship` automatiserar lokalt: typecheck → push → PR → merge → SSH → `docker compose up -d --build` → `/health`-verifiering. Kopiera `.env.ship.example` → `.env.ship` och fyll i `DEVOPS_SSH_CMD` etc.

Standard:
- `DEVOPS_SSH_CMD` — `ssh ga4` (samma SSH-alias som ga4-projektet använder)
- `DEVOPS_SERVER_PATH` — `~/apps/mcp-devops`
- `DEVOPS_HEALTH_URL` — `http://127.0.0.1:3001/health` (compose mappar 3001:3000 så GA4 (3000) inte krockar)

## Miljövariabler

| Variabel | Krav | Beskrivning |
|----------|------|-------------|
| `ADO_ORG` | **ja** | Org-namn (t.ex. `Jollyroom`), inte URL |
| `ADO_EMAIL` | rec. | Basic-auth-användare som paras med PAT (default `mcp-devops@localhost`) |
| `ADO_PAT` | * | Rå PAT från Azure DevOps. Base64-kodas vid runtime till `PERSONAL_ACCESS_TOKEN` |
| `PERSONAL_ACCESS_TOKEN` | * | Förkodad base64 av `email:pat`. Tar prioritet över `ADO_PAT` |
| `ADO_DOMAINS` | nej | Begränsa exponerade tool-domäner (t.ex. `core work-items repositories`) |
| `ADO_DEFAULT_PROJECT` | nej | Sätts som `ado_mcp_project` på child |
| `ADO_DEFAULT_TEAM` | nej | Sätts som `ado_mcp_team` på child |
| `MCP_MODE` | nej | `stdio` (default) eller `http` |
| `HOST`, `PORT` | nej | HTTP bind (default 127.0.0.1:3000) |
| `MCP_AUTH_TOKEN` | rec. i HTTP | Bearer-token som krävs på `/mcp` |
| `ALLOWED_HOSTS` | nej | Komma-separerad host-allowlist |
| `LOG_LEVEL` | nej | `debug`, `info` (default), `warn`, `error` |

`*` = exakt en av `ADO_PAT` eller `PERSONAL_ACCESS_TOKEN` måste vara satt.

## PAT-rättigheter

Skapa PAT i Azure DevOps med scopes som matchar tools du vill exponera. För full funktionalitet:

- Work Items (Read & Write)
- Code (Read)
- Build (Read)
- Release (Read)
- Test Management (Read & Write)
- Project and Team (Read)
- Wiki (Read)

PAT:n som lades in vid initial setup ska **roteras**.

## Filer

| Fil | Syfte |
|-----|-------|
| `src/index.ts` | Entry — dispatchar stdio vs http |
| `src/server/childManager.ts` | Spawnar `@azure-devops/mcp` + ansluter `Client` |
| `src/server/proxyServer.ts` | MCP `Server` som proxar till barn-`Client` |
| `src/server/httpServer.ts` | Streamable HTTP `/mcp` + `/health` + Bearer-auth |
| `src/scripts/verifyRemoteMcp.ts` | Smoke-test mot ett HTTP-endpoint |
| `scripts/ship.mjs` | Deploy-orkestrering |
| `Dockerfile`, `docker-compose.example.yml` | Server-deploy |
| `.vscode/mcp.json` | VS Code MCP-config för direkt `npx`-läge (utan denna gateway) |
