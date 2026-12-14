import { describe, expect, it, vi } from "vitest";
import { chatRequestSchema } from "@wisp/shared";
import type { ChatPrompt, ChatProvider } from "../chat/chat-provider.js";
import { calculatorTool } from "../tools/calculator.js";
import { ToolRegistry } from "../tools/tool-registry.js";
import type { ToolContext, ToolDefinition } from "../tools/tool-types.js";
import { runAgent } from "./agent-orchestrator.js";
import { z } from "zod";

const request = chatRequestSchema.parse({ conversationId: "agent-test", message: "What is 2 plus 2?" });
const context: ToolContext = { ownerId: "test-owner", signal: new AbortController().signal };

async function collect(events: AsyncGenerator<unknown>): Promise<unknown[]> {
  const values: unknown[] = [];
  for await (const event of events) values.push(event);
  return values;
}

function options(provider: ChatProvider, overrides: Partial<Parameters<typeof runAgent>[0]> = {}) {
  return {
    provider,
    registry: new ToolRegistry().register(calculatorTool),
    request,
    toolContext: context,
    signal: new AbortController().signal,
    maxIterations: 4,
    maxToolCalls: 8,
    timeoutMs: 1_000,
    ...overrides
  };
}

describe("agent orchestration", () => {
  it("executes a tool, returns its result to the model, and continues to a final response", async () => {
    const prompts: ChatPrompt[] = [];
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream(prompt) {
        prompts.push(prompt);
        if (prompts.length === 1) {
          yield { type: "tool.call", callId: "call-calc", name: "calculator", arguments: '{"expression":"2 + 2"}' };
        } else {
          yield { type: "text.delta", content: "That comes to 4." };
        }
      }
    };

    const events = await collect(runAgent(options(provider)));
    expect(events).toContainEqual({ type: "tool.call.started", callId: "call-calc", toolName: "calculator", label: "Using the calculator" });
    expect(events).toContainEqual({ type: "tool.call.completed", callId: "call-calc", toolName: "calculator", summary: "Calculated 4." });
    expect(events).toContainEqual({ type: "agent.completed", conversationId: "agent-test" });
    expect(events).toContainEqual({ type: "delta", content: "That comes to 4." });
    expect(prompts[1]?.messages.at(-1)).toEqual({
      type: "function_call_output", callId: "call-calc", output: '{"expression":"2 + 2","result":4}'
    });
    expect(prompts[0]?.tools.map((tool) => tool.name)).toContain("calculator");
  });

  it("returns a structured failure for invalid arguments and never runs the tool", async () => {
    const execute = vi.fn(() => "should not run");
    const schema = z.object({ value: z.number() }).strict();
    const tool: ToolDefinition<typeof schema> = {
      name: "safe_test", description: "Test validation.", inputSchema: schema,
      permission: "read-only", execute, summarize: () => "done"
    };
    let callCount = 0;
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream() {
        callCount += 1;
        if (callCount === 1) yield { type: "tool.call", callId: "bad-args", name: "safe_test", arguments: '{"value":"not-a-number"}' };
        else yield { type: "text.delta", content: "I couldn't use that input." };
      }
    };
    const events = await collect(runAgent(options(provider, { registry: new ToolRegistry().register(tool) })));
    expect(execute).not.toHaveBeenCalled();
    expect(events).toContainEqual(expect.objectContaining({ type: "tool.call.failed", callId: "bad-args" }));
  });

  it("returns unknown-tool failures to the model without executing anything", async () => {
    let callCount = 0;
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream(prompt) {
        callCount += 1;
        if (callCount === 1) yield { type: "tool.call", callId: "missing", name: "unknown_tool", arguments: "{}" };
        else {
          expect(prompt.messages.at(-1)).toMatchObject({ type: "function_call_output", output: expect.stringContaining("not available") });
          yield { type: "text.delta", content: "I don't have that tool." };
        }
      }
    };
    const events = await collect(runAgent(options(provider)));
    expect(events).toContainEqual(expect.objectContaining({ type: "tool.call.failed", toolName: "unknown_tool" }));
    expect(events).toContainEqual({ type: "agent.completed", conversationId: "agent-test" });
  });

  it("enforces the iteration limit before executing another tool call", async () => {
    const execute = vi.fn(() => ({ done: true }));
    const schema = z.object({}).strict();
    const tool: ToolDefinition<typeof schema> = {
      name: "step_test", description: "Test limit.", inputSchema: schema,
      permission: "read-only", execute, summarize: () => "done"
    };
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream() { yield { type: "tool.call", callId: "last-call", name: "step_test", arguments: "{}" }; }
    };
    const events = await collect(runAgent(options(provider, {
      registry: new ToolRegistry().register(tool), maxIterations: 1
    })));
    expect(execute).not.toHaveBeenCalled();
    expect(events).toContainEqual(expect.objectContaining({ type: "agent.failed", message: expect.stringContaining("step limit") }));
  });

  it("enforces the tool-call limit and gives the model a bounded failure result", async () => {
    let turn = 0;
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream(prompt) {
        turn += 1;
        if (turn <= 2) {
          yield { type: "tool.call", callId: `call-${turn}`, name: "calculator", arguments: '{"expression":"1 + 1"}' };
        } else {
          expect(prompt.messages.at(-1)).toMatchObject({
            type: "function_call_output", output: expect.stringContaining("Tool call limit reached")
          });
          yield { type: "text.delta", content: "I reached the action limit." };
        }
      }
    };

    const events = await collect(runAgent(options(provider, { maxToolCalls: 1 })));
    expect(events).toContainEqual(expect.objectContaining({ type: "tool.call.completed", callId: "call-1" }));
    expect(events).toContainEqual(expect.objectContaining({ type: "tool.call.failed", callId: "call-2" }));
    expect(events).toContainEqual({ type: "delta", content: "I reached the action limit." });
    expect(events).toContainEqual({ type: "agent.completed", conversationId: "agent-test" });
  });

  it("emits a safe failure if the provider throws", async () => {
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream() { throw new Error("provider-secret-detail"); }
    };
    const events = await collect(runAgent(options(provider)));
    expect(events).toContainEqual(expect.objectContaining({ type: "agent.failed" }));
    expect(JSON.stringify(events)).not.toContain("provider-secret-detail");
  });

  it("enforces the overall execution timeout", async () => {
    const provider: ChatProvider = {
      isConfigured: true,
      async *stream(_prompt, signal) {
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
        if (signal.aborted) throw new Error("aborted");
        yield { type: "text.delta", content: "unreachable" };
      }
    };
    const events = await collect(runAgent(options(provider, { timeoutMs: 10 })));
    expect(events).toContainEqual(expect.objectContaining({ type: "agent.failed", message: expect.stringContaining("time limit") }));
  });
});
