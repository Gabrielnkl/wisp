export type ChatPromptMessage =
  | { role: "user" | "assistant"; content: string }
  | { type: "function_call"; callId: string; name: string; arguments: string }
  | { type: "function_call_output"; callId: string; output: string };

export type ChatFunctionDefinition = {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  strict: false;
};

export type ChatPrompt = {
  instructions: string;
  messages: ChatPromptMessage[];
  tools: ChatFunctionDefinition[];
};

export type ChatProviderEvent =
  | { type: "text.delta"; content: string }
  | { type: "tool.call"; callId: string; name: string; arguments: string };

export interface ChatProvider {
  readonly isConfigured: boolean;
  stream(prompt: ChatPrompt, signal: AbortSignal): AsyncIterable<ChatProviderEvent>;
}
