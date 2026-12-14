export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatPrompt = {
  instructions: string;
  messages: ChatMessage[];
};

export interface ChatProvider {
  readonly isConfigured: boolean;
  streamText(prompt: ChatPrompt, signal: AbortSignal): AsyncIterable<string>;
}
