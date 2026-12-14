import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { healthResponseSchema } from "@wisp/shared";
import { env } from "./config.js";
import { registerChatRoute } from "./chat/chat-route.js";
import { createOpenAIProvider } from "./chat/openai-provider.js";
import type { ChatProvider } from "./chat/chat-provider.js";
import type { NotesRepository } from "./notes/notes-repository.js";
import { createDefaultToolRegistry } from "./tools/default-tools.js";
import type { ToolRegistry } from "./tools/tool-registry.js";
import type { ToolAuthorization } from "./tools/tool-types.js";
import { TavilySearchProvider, type WebSearchProvider } from "./tools/web-search.js";

export type BuildAppOptions = {
  chatProvider?: ChatProvider;
  toolRegistry?: ToolRegistry;
  notesRepository?: NotesRepository;
  webSearchProvider?: WebSearchProvider;
  authorization?: ToolAuthorization;
  maxIterations?: number;
  maxToolCalls?: number;
  agentTimeoutMs?: number;
  webOrigin?: string;
  logger?: boolean;
};

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? true });

  const webOrigin = options.webOrigin ?? env.WEB_ORIGIN;
  app.register(cors, {
    origin: webOrigin,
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
  const toolRegistry = options.toolRegistry ?? createDefaultToolRegistry();
  const webSearchProvider = options.webSearchProvider ?? new TavilySearchProvider(env.TAVILY_API_KEY);
  registerChatRoute(app, chatProvider, {
    registry: toolRegistry,
    webOrigin,
    toolContext: {
      ownerId: env.WISP_OWNER_ID,
      notesRepository: options.notesRepository,
      webSearchProvider
    },
    authorization: options.authorization,
    maxIterations: options.maxIterations ?? env.AGENT_MAX_ITERATIONS,
    maxToolCalls: options.maxToolCalls ?? env.AGENT_MAX_TOOL_CALLS,
    timeoutMs: options.agentTimeoutMs ?? env.AGENT_TIMEOUT_MS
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
