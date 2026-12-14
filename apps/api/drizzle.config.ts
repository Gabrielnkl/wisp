import { config as loadDotEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "drizzle-kit";

loadDotEnv({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgresql://wisp:wisp@localhost:5432/wisp" }
});
