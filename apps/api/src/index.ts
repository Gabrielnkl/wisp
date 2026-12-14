import { env } from "./config.js";
import { buildApp } from "./app.js";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./db/schema.js";
import { DrizzleNotesRepository } from "./notes/drizzle-notes-repository.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000
});
const database = drizzle(pool, { schema });
const app = buildApp({ notesRepository: new DrizzleNotesRepository(database) });
app.addHook("onClose", async () => pool.end());

try {
  await app.listen({ host: env.API_HOST, port: env.API_PORT });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}
