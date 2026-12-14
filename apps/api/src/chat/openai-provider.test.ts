import { describe, expect, it, vi } from "vitest";
import { OpenAIChatProvider } from "./openai-provider.js";

function createSseResponse(): Response {
  const events = [
    {
      type: "response.output_text.delta",
      delta: "A path opens.",
      item_id: "msg_1",
      output_index: 0,
      content_index: 0
    },
    {
      type: "response.completed",
      response: {
        id: "resp_1", object: "response", created_at: 0, status: "completed", error: null,
        incomplete_details: null, instructions: null, max_output_tokens: null, model: "gpt-6-luna",
        output: [], parallel_tool_calls: false, previous_response_id: null, reasoning: null,
        store: false, temperature: 1, text: { format: { type: "text" } }, tool_choice: "auto",
        tools: [], top_p: 1, usage: null, user: null
      }
    }
  ];
  const body = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(body, { headers: { "content-type": "text/event-stream", "x-request-id": "test-request" } });
}

describe("OpenAIChatProvider", () => {
  it("streams text deltas through the provider abstraction", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => createSseResponse());
    const provider = new OpenAIChatProvider({ apiKey: "test-key", model: "gpt-6-luna", timeoutMs: 10_000, fetch: fetchMock });
    const controller = new AbortController();
    const chunks: string[] = [];

    for await (const chunk of provider.streamText({
      instructions: "Be Wisp.",
      messages: [{ role: "user", content: "Find a possibility." }]
    }, controller.signal)) {
      chunks.push(chunk);
    }

    expect(provider.isConfigured).toBe(true);
    expect(chunks).toEqual(["A path opens."]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, request] = fetchMock.mock.calls[0] ?? [];
    const body = JSON.parse(String(request?.body)) as { model: string; instructions: string };
    expect(body.model).toBe("gpt-6-luna");
    expect(body.instructions).toBe("Be Wisp.");
  });

  it("does not construct an SDK client when no API key is present", async () => {
    const provider = new OpenAIChatProvider({ model: "gpt-6-luna", timeoutMs: 10_000 });
    expect(provider.isConfigured).toBe(false);
    await expect(async () => {
      for await (const _chunk of provider.streamText({ instructions: "Wisp", messages: [] }, new AbortController().signal)) {
        // No output is expected from an unconfigured provider.
      }
    }).rejects.toThrow("OpenAI API key is not configured");
  });
});
