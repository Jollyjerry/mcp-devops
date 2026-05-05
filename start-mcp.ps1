# Start Azure DevOps MCP Server with PAT authentication.
# Reads .env, base64-encodes "<email>:<pat>" into PERSONAL_ACCESS_TOKEN,
# then launches @azure-devops/mcp via npx.
#
# Usage:  .\start-mcp.ps1            (uses ADO_ORG from .env)
#         .\start-mcp.ps1 -Org foo   (override org)

[CmdletBinding()]
param(
    [string]$Org,
    [string]$EnvFile = (Join-Path $PSScriptRoot ".env")
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $EnvFile)) {
    throw "Missing $EnvFile. Copy .env.example to .env and fill in values."
}

$envVars = @{}
Get-Content $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $k, $v = $line.Split("=", 2)
        $envVars[$k.Trim()] = $v.Trim()
    }
}

if (-not $Org) { $Org = $envVars["ADO_ORG"] }
$email = $envVars["ADO_EMAIL"]
$pat   = $envVars["ADO_PAT"]

if (-not $Org)   { throw "ADO_ORG not set (in .env or via -Org parameter)." }
if (-not $email) { throw "ADO_EMAIL not set in .env." }
if (-not $pat)   { throw "ADO_PAT not set in .env." }

$pair = "${email}:${pat}"
$env:PERSONAL_ACCESS_TOKEN = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair))

Write-Host "Starting Azure DevOps MCP for org '$Org' (PAT auth, user $email)..." -ForegroundColor Cyan
& npx -y "@azure-devops/mcp" $Org --authentication pat
