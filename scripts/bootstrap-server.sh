#!/usr/bin/env bash
# Bootstrap script for first-time deploy of mcp-devops on the internal server.
# Run from anywhere on the server; idempotent for re-runs.
#
# Required env vars (passed in or sourced from a temp file):
#   ADO_ORG           e.g. Jollyroom
#   ADO_EMAIL         e.g. jerry.svensson@jollyroom.se
#   ADO_PAT           raw Azure DevOps PAT
#   MCP_AUTH_TOKEN    bearer token clients must present
#
# After success: container is up on host port 3001 and /health returns ok.

set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Jollyjerry/mcp-devops.git}"
APPS_DIR="${APPS_DIR:-$HOME/apps}"
APP_DIR="$APPS_DIR/mcp-devops"
HOST_PORT="${HOST_PORT:-3001}"

require() {
  if [ -z "${!1:-}" ]; then
    echo "[bootstrap] FATAL: missing required env var: $1" >&2
    exit 1
  fi
}

require ADO_ORG
require ADO_EMAIL
require ADO_PAT
require MCP_AUTH_TOKEN

mkdir -p "$APPS_DIR"

if [ -d "$APP_DIR/.git" ]; then
  echo "[bootstrap] Existing checkout found; pulling latest..."
  cd "$APP_DIR"
  git fetch --all --prune
  git checkout main
  git pull --ff-only
else
  echo "[bootstrap] Cloning $REPO_URL into $APP_DIR ..."
  git clone "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

echo "[bootstrap] Writing docker-compose.yml ..."
cat > "$APP_DIR/docker-compose.yml" <<COMPOSE
services:
  mcp-devops:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: mcp-devops
    restart: unless-stopped
    ports:
      - "${HOST_PORT}:3000"
    environment:
      NODE_ENV: production
      MCP_MODE: http
      HOST: 0.0.0.0
      PORT: 3000
      LOG_LEVEL: info
      ADO_ORG: "\${ADO_ORG}"
      ADO_EMAIL: "\${ADO_EMAIL}"
      ADO_PAT: "\${ADO_PAT}"
      MCP_AUTH_TOKEN: "\${MCP_AUTH_TOKEN}"
COMPOSE

echo "[bootstrap] Writing .env (gitignored) with secrets ..."
cat > "$APP_DIR/.env" <<ENV
ADO_ORG=$ADO_ORG
ADO_EMAIL=$ADO_EMAIL
ADO_PAT=$ADO_PAT
MCP_AUTH_TOKEN=$MCP_AUTH_TOKEN
ENV
chmod 600 "$APP_DIR/.env"

echo "[bootstrap] docker compose up -d --build ..."
cd "$APP_DIR"
docker compose up -d --build

echo "[bootstrap] container status:"
docker compose ps

echo "[bootstrap] waiting for /health ..."
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -sS --max-time 5 "http://127.0.0.1:${HOST_PORT}/health" | grep -q '"ok":true'; then
    echo "[bootstrap] /health OK"
    curl -sS "http://127.0.0.1:${HOST_PORT}/health"; echo
    echo
    echo "[bootstrap] DONE. Service is on http://127.0.0.1:${HOST_PORT}/mcp (Bearer required)."
    exit 0
  fi
  sleep 2
done

echo "[bootstrap] /health did not return ok within timeout; check logs:" >&2
docker compose logs --tail=80 >&2
exit 1
