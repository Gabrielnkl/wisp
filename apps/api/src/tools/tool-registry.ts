import { z } from "zod";
import type { ChatFunctionDefinition } from "../chat/chat-provider.js";
import type { ToolAuthorization, ToolContext, ToolDefinition, ToolExecution, PermissionClassification } from "./tool-types.js";

const argumentEnvelopeSchema = z.object({
  callId: z.string().min(1).max(256),
  name: z.string().min(1).max(64),
  arguments: z.string().max(16_000)
}).strict();

type RegisteredTool = ToolDefinition & {
  inputSchema: z.ZodType;
  execute: (input: never, context: ToolContext) => Promise<unknown> | unknown;
};

export class ToolRegistry {
  private readonly tools = new Map<string, RegisteredTool>();

  register<TSchema extends z.ZodType>(tool: ToolDefinition<TSchema>): this {
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(tool.name)) {
      throw new Error(`Invalid tool name: ${tool.name}`);
    }
    if (this.tools.has(tool.name)) throw new Error(`Tool already registered: ${tool.name}`);
    this.tools.set(tool.name, tool as unknown as RegisteredTool);
    return this;
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  list(): Array<Pick<ToolDefinition, "name" | "description" | "permission">> {
    return [...this.tools.values()].map(({ name, description, permission }) => ({ name, description, permission }));
  }

  providerDefinitions(): ChatFunctionDefinition[] {
    return [...this.tools.values()].map((tool) => {
      const jsonSchema = z.toJSONSchema(tool.inputSchema) as Record<string, unknown>;
      const { $schema: _schema, ...parameters } = jsonSchema;
      return {
        type: "function",
        name: tool.name,
        description: tool.description,
        parameters,
        strict: false
      };
    });
  }

  async execute(
    call: { callId: string; name: string; arguments: string },
    context: ToolContext,
    authorization: ToolAuthorization = {}
  ): Promise<ToolExecution> {
    const envelope = argumentEnvelopeSchema.safeParse(call);
    if (!envelope.success) {
      return { ok: false, content: JSON.stringify({ error: "Tool call was malformed." }), message: "Tool call was malformed." };
    }

    const tool = this.tools.get(envelope.data.name);
    if (!tool) {
      return { ok: false, content: JSON.stringify({ error: "That tool is not available." }), message: "Tool is not available." };
    }

    if (!permissionAllowed(tool.permission, envelope.data.callId, authorization)) {
      return {
        ok: false,
        content: JSON.stringify({ error: "This action requires user approval." }),
        message: "This action requires user approval."
      };
    }

    let rawArguments: unknown;
    try {
      rawArguments = JSON.parse(envelope.data.arguments) as unknown;
    } catch {
      return { ok: false, content: JSON.stringify({ error: "Tool arguments were not valid JSON." }), message: "Arguments were not valid JSON." };
    }

    const parsed = tool.inputSchema.safeParse(rawArguments);
    if (!parsed.success) {
      return { ok: false, content: JSON.stringify({ error: "Tool arguments did not match the tool schema." }), message: "Arguments did not match the tool schema." };
    }

    try {
      const result = await tool.execute(parsed.data as never, context);
      const content = JSON.stringify(result);
      if (content === undefined || content.length > 24_000) {
        throw new Error("Tool result exceeded the allowed size");
      }
      const summary = tool.summarize(result).slice(0, 300) || "Completed.";
      return { ok: true, content, summary };
    } catch {
      return {
        ok: false,
        content: JSON.stringify({ error: "The tool could not complete this request." }),
        message: "The tool could not complete this request."
      };
    }
  }
}

export function permissionAllowed(
  permission: PermissionClassification,
  callId: string,
  authorization: ToolAuthorization
): boolean {
  if (permission === "read-only" || permission === "reversible") return true;
  return authorization.approvedCallIds?.has(callId) ?? false;
}
