import { config as loadDotEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

loadDotEnv({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });

const envSchema = z.object({
  API_HOST: z.string().default("0.0.0.0"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url().default("postgresql://wisp:wisp@localhost:5432/wisp"),
  WEB_ORIGIN: z.url().default("http://localhost:5173"),
  OPENAI_API_KEY: z.string().trim().optional().transform((value) => value || undefined),
  OPENAI_MODEL: z.string().trim().min(1).default("gpt-6-luna"),
  OPENAI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(45_000),
  AGENT_MAX_ITERATIONS: z.coerce.number().int().min(1).max(10).default(6),
  AGENT_MAX_TOOL_CALLS: z.coerce.number().int().min(1).max(20).default(10),
  AGENT_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(180_000).default(90_000),
  TAVILY_API_KEY: z.string().trim().optional().transform((value) => value || undefined),
  WISP_OWNER_ID: z.string().trim().min(1).max(128).default("local")
});

export function parseConfig(values: NodeJS.ProcessEnv) {
  return envSchema.parse(values);
}

export const env = parseConfig(process.env);

export type AppConfig = z.infer<typeof envSchema>;
