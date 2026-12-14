import { env } from "./config.js";
import { buildApp } from "./app.js";

const app = buildApp();

try {
  await app.listen({ host: env.API_HOST, port: env.API_PORT });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
