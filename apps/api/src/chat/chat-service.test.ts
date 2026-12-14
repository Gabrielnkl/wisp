import { describe, expect, it } from "vitest";
import { chatRequestSchema } from "@wisp/shared";
import { buildChatPrompt } from "./chat-service.js";

describe("buildChatPrompt", () => {
  it("keeps prior conversation turns and appends the current user message", () => {
    const request = chatRequestSchema.parse({
      conversationId: "conversation-1",
      message: "Could it be a tiny bookshop?",
      history: [
        { role: "user", content: "I want to make a place people remember." },
        { role: "assistant", content: "A place with a strong point of view?" }
      ]
    });

    const prompt = buildChatPrompt(request);
    expect(prompt.instructions).toContain("You are Wisp");
    expect(prompt.messages).toEqual([
      { role: "user", content: "I want to make a place people remember." },
      { role: "assistant", content: "A place with a strong point of view?" },
      { role: "user", content: "Could it be a tiny bookshop?" }
    ]);
  });
});
