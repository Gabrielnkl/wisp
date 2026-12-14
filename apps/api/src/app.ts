import Fastify, { type FastifyInstance } from "fastify";
import { healthResponseSchema } from "@wisp/shared";

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: true });

  app.get("/health", async (_request, reply) => {
    const response = {
      status: "ok" as const,
      service: "wisp-api" as const,
      timestamp: new Date().toISOString()
    };
    return reply.code(200).send(healthResponseSchema.parse(response));
  });

  app.setErrorHandler((error: unknown, _request, reply) => {
    app.log.error(error);
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error
      && typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500
      ? error.statusCode : 500;
    return reply.code(statusCode).send({
      error: statusCode === 500
        ? "Internal Server Error"
        : error instanceof Error ? error.message : "Request Error"
    });
  });

  return app;
}
