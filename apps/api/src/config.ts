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
  OPENAI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(45_000)
});

export function parseConfig(values: NodeJS.ProcessEnv) {
  return envSchema.parse(values);
}

export const env = parseConfig(process.env);

export type AppConfig = z.infer<typeof envSchema>;
