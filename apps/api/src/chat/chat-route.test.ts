import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { ChatPrompt, ChatProvider } from "./chat-provider.js";

describe("POST /chat", () => {
  let app: ReturnType<typeof buildApp>;
  let prompt: ChatPrompt | undefined;
  const streamText = vi.fn(async function* (input: ChatPrompt) {
    prompt = input;
    yield "A tiny bookshop ";
    yield "with a listening room.";
  });
  const provider: ChatProvider = { isConfigured: true, streamText };

  beforeEach(() => {
    prompt = undefined;
    streamText.mockClear();
    app = buildApp({ chatProvider: provider, logger: false });
  });

  afterEach(async () => app.close());

  it("validates input and streams typed deltas with conversation history", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/chat",
      payload: {
        conversationId: "conversation-42",
        message: "Could it be a tiny bookshop?",
        history: [
          { role: "user", content: "I want to make a place people remember." },
          { role: "assistant", content: "A place with a strong point of view?" }
        ]
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    expect(response.body).toContain('"type":"delta","content":"A tiny bookshop "');
    expect(response.body).toContain('"type":"done","conversationId":"conversation-42"');
    expect(prompt?.messages).toHaveLength(3);
    expect(prompt?.messages.at(-1)).toEqual({ role: "user", content: "Could it be a tiny bookshop?" });
  });

  it("rejects malformed requests before calling the provider", async () => {
    const response = await app.inject({ method: "POST", url: "/chat", payload: { message: "" } });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Invalid chat request" });
    expect(streamText).not.toHaveBeenCalled();
  });

  it("returns a clear server configuration error without starting a stream", async () => {
    const unconfigured = buildApp({
      logger: false,
      chatProvider: { isConfigured: false, async *streamText() { yield "never"; } }
    });
    const response = await unconfigured.inject({
      method: "POST", url: "/chat", payload: { conversationId: "c1", message: "Hello" }
    });
    await unconfigured.close();
    expect(response.statusCode).toBe(503);
    expect(response.json().error).toContain("OPENAI_API_KEY");
  });

  it("reports provider failures as an SSE error without leaking provider details", async () => {
    const failingProvider: ChatProvider = {
      isConfigured: true,
      async *streamText() {
        yield "A start, then ";
        throw new Error("private provider response details");
      }
    };
    const failingApp = buildApp({ chatProvider: failingProvider, logger: false });
    const response = await failingApp.inject({
      method: "POST", url: "/chat", payload: { conversationId: "c2", message: "Imagine something" }
    });
    await failingApp.close();
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('"type":"error"');
    expect(response.body).not.toContain("private provider response details");
  });

  it("validates provider output before writing it to the stream", async () => {
    const invalidProvider: ChatProvider = {
      isConfigured: true,
      async *streamText() { yield "x".repeat(10_001); }
    };
    const invalidApp = buildApp({ chatProvider: invalidProvider, logger: false });
    const response = await invalidApp.inject({
      method: "POST", url: "/chat", payload: { conversationId: "c3", message: "Say hello" }
    });
    await invalidApp.close();
    expect(response.body).toContain('"type":"error"');
    expect(response.body).not.toContain("x".repeat(30));
  });
});
