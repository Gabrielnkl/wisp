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

  async *streamText(prompt: ChatPrompt, signal: AbortSignal): AsyncIterable<string> {
    if (!this.client) {
      throw new Error("OpenAI API key is not configured");
    }

    const stream = await this.client.responses.create({
      model: this.options.model,
      instructions: prompt.instructions,
      input: prompt.messages,
      stream: true
    }, { signal });

    for await (const event of stream) {
      if (event.type === "response.output_text.delta") {
        yield event.delta;
      } else if (event.type === "response.failed" || event.type === "error") {
        throw new Error("OpenAI returned a failed response");
      }
    }
  }
}

export function createOpenAIProvider(options: OpenAIProviderOptions): OpenAIChatProvider {
  return new OpenAIChatProvider(options);
}
