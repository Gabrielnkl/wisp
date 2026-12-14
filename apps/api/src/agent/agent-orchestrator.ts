import { z } from "zod";
import { chatStreamEventSchema, type AgentLifecycleEvent, type ChatRequest, type ChatStreamEvent } from "@wisp/shared";
import type { ChatPromptMessage, ChatProvider } from "../chat/chat-provider.js";
import { buildChatPrompt } from "../chat/chat-service.js";
import type { ToolAuthorization, ToolContext } from "../tools/tool-types.js";
import { ToolRegistry } from "../tools/tool-registry.js";

const modelToolCallSchema = z.object({
  callId: z.string().min(1).max(256),
  name: z.string().min(1).max(64),
  arguments: z.string().max(16_000)
}).strict();

export type AgentRunOptions = {
  provider: ChatProvider;
  registry: ToolRegistry;
  request: ChatRequest;
  toolContext: ToolContext;
  signal: AbortSignal;
  authorization?: ToolAuthorization;
  maxIterations: number;
  maxToolCalls: number;
  timeoutMs: number;
};

export type AgentEvent = ChatStreamEvent | AgentLifecycleEvent;

export async function* runAgent(options: AgentRunOptions): AsyncGenerator<AgentEvent> {
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(new Error("Agent timed out")), options.timeoutMs);
  const signal = AbortSignal.any([options.signal, timeoutController.signal]);
  const messages = [...buildChatPrompt(options.request).messages];
  const tools = options.registry.providerDefinitions();
  let toolCallCount = 0;

  try {
    yield { type: "agent.started", conversationId: options.request.conversationId };

    for (let iteration = 0; iteration < options.maxIterations; iteration += 1) {
      if (options.signal.aborted) return;
      if (timeoutController.signal.aborted) {
        yield failed(options.request.conversationId, "Wisp hit its time limit while working on that.");
        return;
      }

      yield {
        type: "agent.thinking",
        activity: toolCallCount > 0 ? "Putting the results together" : iteration === 0 ? "Exploring the request" : "Considering available tools"
      };
      const prompt = {
        instructions: buildChatPrompt(options.request).instructions,
        messages,
        tools
      };
      const calls: Array<z.infer<typeof modelToolCallSchema>> = [];

      try {
        for await (const providerEvent of options.provider.stream(prompt, signal)) {
          if (options.signal.aborted) return;
          if (signal.aborted) throw signal.reason ?? new Error("Agent timed out");
          if (providerEvent.type === "text.delta") {
            if (providerEvent.content) {
              yield chatStreamEventSchema.parse({ type: "delta", content: providerEvent.content });
            }
          } else {
            const parsedCall = modelToolCallSchema.safeParse({
              callId: providerEvent.callId,
              name: providerEvent.name,
              arguments: providerEvent.arguments
            });
            if (!parsedCall.success) throw new Error("Model returned an invalid tool call");
            calls.push(parsedCall.data);
          }
        }
      } catch {
        if (options.signal.aborted) return;
        if (timeoutController.signal.aborted) {
          yield failed(options.request.conversationId, "Wisp hit its time limit while working on that.");
        } else {
          yield failed(options.request.conversationId, "Wisp couldn't complete the response. Try again in a moment.");
        }
        return;
      }

      if (signal.aborted) {
        if (options.signal.aborted) return;
        yield failed(options.request.conversationId, "Wisp hit its time limit while working on that.");
        return;
      }

      if (calls.length === 0) {
        yield { type: "agent.completed", conversationId: options.request.conversationId };
        return;
      }

      messages.push(...calls.map((call): ChatPromptMessage => ({
        type: "function_call",
        callId: call.callId,
        name: call.name,
        arguments: call.arguments
      })));

      if (iteration === options.maxIterations - 1) {
        for (const call of calls) {
          yield {
            type: "tool.call.failed",
            callId: call.callId,
            toolName: call.name,
            message: "Step limit reached before this action could run."
          };
        }
        yield failed(options.request.conversationId, "Wisp reached its step limit before it could finish.");
        return;
      }

      for (const call of calls) {
        toolCallCount += 1;
        const tool = options.registry.get(call.name);
        yield {
          type: "tool.call.started",
          callId: call.callId,
          toolName: call.name,
          label: tool ? toolLabel(tool.name) : "Checking an unavailable tool"
        };

        let result;
        if (toolCallCount > options.maxToolCalls) {
          result = {
            ok: false as const,
            content: JSON.stringify({ error: "Tool call limit reached." }),
            message: "Tool call limit reached for this response."
          };
        } else {
          try {
            result = await awaitWithSignal(
              options.registry.execute(call, { ...options.toolContext, signal }, options.authorization),
              signal
            );
          } catch {
            if (options.signal.aborted) return;
            if (timeoutController.signal.aborted) {
              yield failed(options.request.conversationId, "Wisp hit its time limit while working on that.");
              return;
            }
            result = {
              ok: false as const,
              content: JSON.stringify({ error: "The tool could not complete this request." }),
              message: "The tool could not complete this request."
            };
          }
        }

        if (result.ok) {
          yield {
            type: "tool.call.completed",
            callId: call.callId,
            toolName: call.name,
            summary: result.summary
          };
        } else {
          yield {
            type: "tool.call.failed",
            callId: call.callId,
            toolName: call.name,
            message: result.message
          };
        }
        messages.push({ type: "function_call_output", callId: call.callId, output: result.content });
      }
    }

    yield failed(options.request.conversationId, "Wisp reached its step limit before it could finish.");
  } finally {
    clearTimeout(timeout);
  }
}

function failed(conversationId: string, message: string): AgentLifecycleEvent {
  return { type: "agent.failed", conversationId, message };
}

function toolLabel(name: string): string {
  switch (name) {
    case "calculator": return "Using the calculator";
    case "get_current_time": return "Checking the current time";
    case "web_search": return "Searching the web";
    case "create_note": return "Saving a note";
    case "list_notes": return "Looking through saved notes";
    default: return `Using ${name.slice(0, 56)}`;
  }
}

async function awaitWithSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) throw signal.reason ?? new Error("Operation aborted");
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new Error("Operation aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}
