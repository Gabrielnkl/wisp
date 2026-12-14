import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { healthResponseSchema } from "@wisp/shared";
import { env } from "./config.js";
import { registerChatRoute } from "./chat/chat-route.js";
import { createOpenAIProvider } from "./chat/openai-provider.js";
import type { ChatProvider } from "./chat/chat-provider.js";

export type BuildAppOptions = {
  chatProvider?: ChatProvider;
  webOrigin?: string;
  logger?: boolean;
};

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? true });

  app.register(cors, {
    origin: options.webOrigin ?? env.WEB_ORIGIN,
    methods: ["GET", "POST", "OPTIONS"]
  });

  app.get("/health", async (_request, reply) => {
    const response = {
      status: "ok" as const,
      service: "wisp-api" as const,
      timestamp: new Date().toISOString()
    };
    return reply.code(200).send(healthResponseSchema.parse(response));
  });

  const chatProvider = options.chatProvider ?? createOpenAIProvider({
    apiKey: env.OPENAI_API_KEY,
    model: env.OPENAI_MODEL,
    timeoutMs: env.OPENAI_TIMEOUT_MS
  });
  registerChatRoute(app, chatProvider);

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
