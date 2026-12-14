import type { ChatRequest } from "@wisp/shared";
import { WISP_PERSONALITY } from "../personality.js";
import type { ChatPrompt } from "./chat-provider.js";

export function buildChatPrompt(request: ChatRequest): ChatPrompt {
  return {
    instructions: WISP_PERSONALITY,
    messages: [
      ...request.history.map(({ role, content }) => ({ role, content })),
      { role: "user", content: request.message }
    ],
    tools: []
  };
}
