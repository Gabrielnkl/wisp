import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { ChatProvider } from "./chat/chat-provider.js";

describe("GET /health", () => {
  const provider: ChatProvider = {
    isConfigured: true,
    async *stream() { yield { type: "text.delta", content: "Hello" }; }
  };
  const app = buildApp({ chatProvider: provider, logger: false });
  afterEach(async () => app.close());

  it("returns the shared health response shape", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok", service: "wisp-api" });
    expect(Number.isNaN(Date.parse(response.json().timestamp))).toBe(false);
  });
});
