import type { FastifyInstance, FastifyReply } from "fastify";
import {
  chatHttpErrorSchema,
  chatRequestSchema,
  chatStreamEventSchema,
  chatWireEventSchema,
  type ChatWireEvent
} from "@wisp/shared";
import type { ChatProvider } from "./chat-provider.js";
import { runAgent } from "../agent/agent-orchestrator.js";
import type { ToolRegistry } from "../tools/tool-registry.js";
import type { ToolContext, ToolAuthorization } from "../tools/tool-types.js";

const unavailableMessage = "Chat is not configured on the server. Add OPENAI_API_KEY to the API environment.";

export type ChatRouteOptions = {
  registry: ToolRegistry;
  toolContext: Omit<ToolContext, "signal">;
  authorization?: ToolAuthorization;
  webOrigin: string;
  maxIterations: number;
  maxToolCalls: number;
  timeoutMs: number;
};

export function registerChatRoute(app: FastifyInstance, provider: ChatProvider, options: ChatRouteOptions): void {
  app.post("/chat", async (request, reply) => {
    const parsedRequest = chatRequestSchema.safeParse(request.body);
    if (!parsedRequest.success) {
      return reply.code(400).send(chatHttpErrorSchema.parse({ error: "Invalid chat request" }));
    }

    if (!provider.isConfigured) {
      return reply.code(503).send(chatHttpErrorSchema.parse({ error: unavailableMessage }));
    }

    reply.hijack();
    const response = reply.raw;
    const abortController = new AbortController();
    const abortOnClose = () => abortController.abort();
    response.once("close", abortOnClose);
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...(request.headers.origin === options.webOrigin
        ? { "Access-Control-Allow-Origin": options.webOrigin, Vary: "Origin" }
        : {})
    });

    try {
      let completed = false;
      let failureMessage = "Wisp couldn't complete the response. Try again in a moment.";
      for await (const event of runAgent({
        provider,
        registry: options.registry,
        request: parsedRequest.data,
        toolContext: { ...options.toolContext, signal: abortController.signal },
        signal: abortController.signal,
        authorization: options.authorization,
        maxIterations: options.maxIterations,
        maxToolCalls: options.maxToolCalls,
        timeoutMs: options.timeoutMs
      })) {
        const validatedEvent = chatWireEventSchema.parse(event);
        if (validatedEvent.type === "agent.completed") completed = true;
        if (validatedEvent.type === "agent.failed") failureMessage = validatedEvent.message;
        await writeEvent(reply, validatedEvent);
      }
      if (!abortController.signal.aborted && completed) {
        await writeEvent(reply, chatStreamEventSchema.parse({
          type: "done", conversationId: parsedRequest.data.conversationId
        }));
      } else if (!abortController.signal.aborted) {
        await writeEvent(reply, chatStreamEventSchema.parse({ type: "error", message: failureMessage }));
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        try {
          const failed = chatWireEventSchema.parse({
            type: "agent.failed",
            conversationId: parsedRequest.data.conversationId,
            message: "Wisp couldn't complete the response. Try again in a moment."
          });
          await writeEvent(reply, failed);
          await writeEvent(reply, chatStreamEventSchema.parse({
            type: "error", message: "Wisp couldn't complete the response. Try again in a moment."
          }));
        } catch {
          // The client may have disconnected while the provider was failing.
        }
      }
    } finally {
      response.off("close", abortOnClose);
      if (!response.writableEnded) response.end();
    }
  });
}

async function writeEvent(reply: FastifyReply, event: ChatWireEvent): Promise<void> {
  const response = reply.raw;
  const data = `data: ${JSON.stringify(chatWireEventSchema.parse(event))}\n\n`;
  if (response.destroyed) throw new Error("Chat client disconnected");
  if (response.write(data)) return;

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      response.off("drain", onDrain);
      response.off("close", onClose);
      response.off("error", onError);
    };
    const onDrain = () => { cleanup(); resolve(); };
    const onClose = () => { cleanup(); reject(new Error("Chat client disconnected")); };
    const onError = (error: Error) => { cleanup(); reject(error); };
    response.once("drain", onDrain);
    response.once("close", onClose);
    response.once("error", onError);
  });
}
