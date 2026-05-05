import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  ADO_ORG: z.string().trim().min(1),
  ADO_EMAIL: z.string().trim().min(1).default("mcp-devops@localhost"),
  ADO_PAT: z.string().trim().min(1).optional(),
  PERSONAL_ACCESS_TOKEN: z.string().trim().min(1).optional(),
  ADO_DOMAINS: z.string().trim().optional(),
  ADO_DEFAULT_PROJECT: z.string().trim().optional(),
  ADO_DEFAULT_TEAM: z.string().trim().optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  MCP_MODE: z.enum(["stdio", "http"]).default("stdio"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().trim().min(1).default("127.0.0.1"),
  ALLOWED_HOSTS: z.string().trim().optional(),
  MCP_AUTH_TOKEN: z.string().trim().optional()
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
}

export const env = parsed.data;

export function resolvePersonalAccessToken(): string {
  if (env.PERSONAL_ACCESS_TOKEN) return env.PERSONAL_ACCESS_TOKEN;
  if (!env.ADO_PAT) {
    throw new Error(
      "Missing PAT. Set PERSONAL_ACCESS_TOKEN (base64 of email:pat) or ADO_PAT (raw) in env."
    );
  }
  const pair = `${env.ADO_EMAIL}:${env.ADO_PAT}`;
  return Buffer.from(pair, "utf8").toString("base64");
}
