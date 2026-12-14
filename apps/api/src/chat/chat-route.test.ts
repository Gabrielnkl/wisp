import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { ChatPrompt, ChatProvider } from "./chat-provider.js";

describe("POST /chat", () => {
  let app: ReturnType<typeof buildApp>;
  let prompt: ChatPrompt | undefined;
  const stream = vi.fn(async function* (input: ChatPrompt) {
    prompt = input;
    yield { type: "text.delta" as const, content: "A tiny bookshop " };
    yield { type: "text.delta" as const, content: "with a listening room." };
  });
  const provider: ChatProvider = { isConfigured: true, stream };

  beforeEach(() => {
    prompt = undefined;
    stream.mockClear();
    app = buildApp({ chatProvider: provider, logger: false });
  });

  afterEach(async () => app.close());

  it("validates input and streams typed deltas with conversation history", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/chat",
      headers: { origin: "http://localhost:5173" },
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
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(response.body).toContain('"type":"delta","content":"A tiny bookshop "');
    expect(response.body).toContain('"type":"agent.completed","conversationId":"conversation-42"');
    expect(response.body).toContain('"type":"done","conversationId":"conversation-42"');
    expect(response.body).toContain('"type":"agent.started"');
    expect(prompt?.messages).toHaveLength(3);
    expect(prompt?.messages.at(-1)).toEqual({ role: "user", content: "Could it be a tiny bookshop?" });
  });

  it("rejects malformed requests before calling the provider", async () => {
    const response = await app.inject({ method: "POST", url: "/chat", payload: { message: "" } });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "Invalid chat request" });
    expect(stream).not.toHaveBeenCalled();
  });

  it("returns a clear server configuration error without starting a stream", async () => {
    const unconfigured = buildApp({
      logger: false,
      chatProvider: { isConfigured: false, async *stream() { yield { type: "text.delta" as const, content: "never" }; } }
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
      async *stream() {
        yield { type: "text.delta" as const, content: "A start, then " };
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
      async *stream() { yield { type: "text.delta" as const, content: "x".repeat(10_001) }; }
    };
    const invalidApp = buildApp({ chatProvider: invalidProvider, logger: false });
    const response = await invalidApp.inject({
      method: "POST", url: "/chat", payload: { conversationId: "c3", message: "Say hello" }
    });
    await invalidApp.close();
    expect(response.body).toContain('"type":"error"');
    expect(response.body).not.toContain("x".repeat(30));
  });

  it("exposes tool lifecycle events and returns the result to a later model turn", async () => {
    let turn = 0;
    const toolProvider: ChatProvider = {
      isConfigured: true,
      async *stream(input) {
        turn += 1;
        if (turn === 1) {
          expect(input.tools.map((item) => item.name)).toContain("calculator");
          yield { type: "tool.call", callId: "call-22", name: "calculator", arguments: '{"expression":"6 * 7"}' };
        } else {
          expect(input.messages.at(-1)).toMatchObject({ type: "function_call_output", output: expect.stringContaining("42") });
          yield { type: "text.delta", content: "That's 42." };
        }
      }
    };
    const toolApp = buildApp({ chatProvider: toolProvider, logger: false, maxIterations: 3 });
    const response = await toolApp.inject({
      method: "POST", url: "/chat", payload: { conversationId: "tool-chat", message: "What is 6 times 7?" }
    });
    await toolApp.close();

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('"type":"agent.started"');
    expect(response.body).toContain('"type":"agent.thinking"');
    expect(response.body).toContain('"type":"tool.call.started","callId":"call-22","toolName":"calculator"');
    expect(response.body).toContain('"type":"tool.call.completed"');
    expect(response.body).toContain('"type":"agent.completed"');
    expect(response.body).toContain("That's 42.");
  });
});
