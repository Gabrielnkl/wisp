import type { FastifyInstance, FastifyReply } from "fastify";
import {
  chatHttpErrorSchema,
  chatRequestSchema,
  chatStreamEventSchema,
  type ChatStreamEvent
} from "@wisp/shared";
import type { ChatProvider } from "./chat-provider.js";
import { buildChatPrompt } from "./chat-service.js";

const unavailableMessage = "Chat is not configured on the server. Add OPENAI_API_KEY to the API environment.";
const providerErrorMessage = "Wisp hit a snag while responding. Try again in a moment.";

export function registerChatRoute(app: FastifyInstance, provider: ChatProvider): void {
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
      "X-Accel-Buffering": "no"
    });

    try {
      const prompt = buildChatPrompt(parsedRequest.data);
      for await (const content of provider.streamText(prompt, abortController.signal)) {
        if (!content) continue;
        const event = chatStreamEventSchema.parse({ type: "delta", content });
        await writeEvent(reply, event);
      }
      if (!abortController.signal.aborted) {
        const event = chatStreamEventSchema.parse({
          type: "done",
          conversationId: parsedRequest.data.conversationId
        });
        await writeEvent(reply, event);
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        app.log.error({ err: error, conversationId: parsedRequest.data.conversationId }, "Chat provider failed");
        try {
          const event = chatStreamEventSchema.parse({ type: "error", message: providerErrorMessage });
          await writeEvent(reply, event);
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

async function writeEvent(reply: FastifyReply, event: ChatStreamEvent): Promise<void> {
  const response = reply.raw;
  const data = `data: ${JSON.stringify(chatStreamEventSchema.parse(event))}\n\n`;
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
