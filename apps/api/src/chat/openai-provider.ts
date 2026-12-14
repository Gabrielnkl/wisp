import OpenAI from "openai";
import type { ChatPrompt, ChatProvider } from "./chat-provider.js";

export type OpenAIProviderOptions = {
  apiKey?: string;
  model: string;
  timeoutMs: number;
  fetch?: typeof globalThis.fetch;
};

export class OpenAIChatProvider implements ChatProvider {
  private readonly client: OpenAI | undefined;

  constructor(private readonly options: OpenAIProviderOptions) {
    this.client = options.apiKey
      ? new OpenAI({ apiKey: options.apiKey, timeout: options.timeoutMs, maxRetries: 0, fetch: options.fetch })
      : undefined;
  }

  get isConfigured(): boolean {
    return this.client !== undefined;
  }

  async *stream(prompt: ChatPrompt, signal: AbortSignal) {
    if (!this.client) {
      throw new Error("OpenAI API key is not configured");
    }

    const input = prompt.messages.map((message) => {
      if ("role" in message) return { role: message.role, content: message.content };
      if (message.type === "function_call") {
        return { type: "function_call" as const, call_id: message.callId, name: message.name, arguments: message.arguments };
      }
      return { type: "function_call_output" as const, call_id: message.callId, output: message.output };
    });
    const stream = await this.client.responses.create({
      model: this.options.model,
      instructions: prompt.instructions,
      input,
      tools: prompt.tools,
      tool_choice: "auto",
      stream: true
    }, { signal });

    let completed = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") {
        yield { type: "text.delta" as const, content: event.delta };
      } else if (event.type === "response.refusal.delta") {
        yield { type: "text.delta" as const, content: event.delta };
      } else if (event.type === "response.output_item.done" && event.item.type === "function_call") {
        yield {
          type: "tool.call" as const,
          callId: event.item.call_id,
          name: event.item.name,
          arguments: event.item.arguments
        };
      } else if (event.type === "response.completed") {
        completed = true;
      } else if (event.type === "response.failed" || event.type === "response.incomplete" || event.type === "error") {
        throw new Error("OpenAI returned a failed response");
      }
    }

    if (!completed) throw new Error("OpenAI response stream ended without completion");
  }
}

export function createOpenAIProvider(options: OpenAIProviderOptions): OpenAIChatProvider {
  return new OpenAIChatProvider(options);
}
