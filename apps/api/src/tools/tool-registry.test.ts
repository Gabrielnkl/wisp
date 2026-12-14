import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createDefaultToolRegistry } from "./default-tools.js";
import { calculatorTool, calculateExpression } from "./calculator.js";
import { ToolRegistry } from "./tool-registry.js";
import type { ToolContext, ToolDefinition } from "./tool-types.js";

const context: ToolContext = { ownerId: "owner-a", signal: new AbortController().signal };

describe("ToolRegistry", () => {
  it("registers, discovers, and retrieves the initial tools", () => {
    const registry = createDefaultToolRegistry();
    expect(registry.list().map((tool) => tool.name)).toEqual([
      "calculator", "get_current_time", "web_search", "create_note", "list_notes"
    ]);
    expect(registry.get("calculator")).toBe(calculatorTool);
    expect(registry.providerDefinitions().every((tool) => tool.type === "function")).toBe(true);
  });

  it("rejects invalid names and duplicate registrations", () => {
    const registry = new ToolRegistry().register(calculatorTool);
    expect(() => registry.register(calculatorTool)).toThrow("already registered");
    const invalid = { ...calculatorTool, name: "run shell" };
    expect(() => registry.register(invalid)).toThrow("Invalid tool name");
  });

  it("validates arguments and executes a valid read-only tool", async () => {
    const registry = new ToolRegistry().register(calculatorTool);
    const invalid = await registry.execute({ callId: "call-1", name: "calculator", arguments: "{}" }, context);
    expect(invalid.ok).toBe(false);

    const valid = await registry.execute({
      callId: "call-2", name: "calculator", arguments: JSON.stringify({ expression: "(7 + 5) * 3" })
    }, context);
    expect(valid).toEqual({ ok: true, content: '{"expression":"(7 + 5) * 3","result":36}', summary: "Calculated 36." });
  });

  it("does not execute unknown tools, invalid JSON, or unsafe calculator expressions", async () => {
    const registry = new ToolRegistry().register(calculatorTool);
    const unknown = await registry.execute({ callId: "c1", name: "shell", arguments: "{}" }, context);
    const badJson = await registry.execute({ callId: "c2", name: "calculator", arguments: "not-json" }, context);
    const unsafe = await registry.execute({
      callId: "c3", name: "calculator", arguments: JSON.stringify({ expression: "process.exit()" })
    }, context);
    expect(unknown.ok).toBe(false);
    expect(badJson.ok).toBe(false);
    expect(unsafe.ok).toBe(false);
  });

  it("requires trusted approval for approval-required tools", async () => {
    const execute = vi.fn(async () => ({ done: true }));
    const approvalTool: ToolDefinition<typeof approvalSchema> = {
      name: "approve_test",
      description: "Testing approval.",
      inputSchema: approvalSchema,
      permission: "approval-required",
      execute,
      summarize: () => "Done."
    };
    const registry = new ToolRegistry().register(approvalTool);
    const call = { callId: "approved-call", name: "approve_test", arguments: "{}" };

    const denied = await registry.execute(call, context);
    expect(denied.ok).toBe(false);
    expect(execute).not.toHaveBeenCalled();

    const approved = await registry.execute(call, context, { approvedCallIds: new Set(["approved-call"]) });
    expect(approved.ok).toBe(true);
    expect(execute).toHaveBeenCalledTimes(1);
  });
});

const approvalSchema = z.object({}).strict();

describe("calculator", () => {
  it.each([
    ["2 + 3 * 4", 14],
    ["-(2 + 3)^2", -25],
    ["2^3^2", 512],
    ["10 % 4", 2]
  ])("evaluates %s", (expression, expected) => {
    expect(calculateExpression(expression)).toBe(expected);
  });

  it("rejects division by zero, oversized results, and malformed input", () => {
    expect(() => calculateExpression("1 / 0")).toThrow("Division by zero");
    expect(() => calculateExpression("10^100")).toThrow("supported range");
    expect(() => calculateExpression("1; globalThis.hacked = true")).toThrow("unsupported character");
  });
});
