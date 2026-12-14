import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  API_HOST: z.string().default("0.0.0.0"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url().default("postgresql://wisp:wisp@localhost:5432/wisp")
});

export const env = envSchema.parse(process.env);
