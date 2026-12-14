import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("wisp-api"),
  timestamp: z.iso.datetime()
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const chatHistoryMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(8_000)
}).strict();

export const chatRequestSchema = z.object({
  conversationId: z.string().trim().min(1).max(128),
  message: z.string().min(1).max(8_000).refine((value) => value.trim().length > 0),
  history: z.array(chatHistoryMessageSchema).max(40).default([])
}).strict().superRefine((request, context) => {
  const totalCharacters = request.message.length + request.history.reduce(
    (total, message) => total + message.content.length,
    0
  );
  if (totalCharacters > 50_000) {
    context.addIssue({ code: "custom", message: "Conversation context is too long" });
  }
});

export type ChatHistoryMessage = z.infer<typeof chatHistoryMessageSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const chatStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), content: z.string().min(1).max(10_000) }).strict(),
  z.object({ type: z.literal("done"), conversationId: z.string().min(1).max(128) }).strict(),
  z.object({ type: z.literal("error"), message: z.string().min(1).max(500) }).strict()
]);

export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;

export const agentLifecycleEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("agent.started"), conversationId: z.string().min(1).max(128) }).strict(),
  z.object({
    type: z.literal("agent.thinking"),
    activity: z.enum(["Exploring the request", "Considering available tools", "Putting the results together"])
  }).strict(),
  z.object({
    type: z.literal("tool.call.started"), callId: z.string().min(1).max(256),
    toolName: z.string().min(1).max(64), label: z.string().min(1).max(120)
  }).strict(),
  z.object({
    type: z.literal("tool.call.completed"), callId: z.string().min(1).max(256),
    toolName: z.string().min(1).max(64), summary: z.string().min(1).max(300)
  }).strict(),
  z.object({
    type: z.literal("tool.call.failed"), callId: z.string().min(1).max(256),
    toolName: z.string().min(1).max(64), message: z.string().min(1).max(300)
  }).strict(),
  z.object({ type: z.literal("agent.completed"), conversationId: z.string().min(1).max(128) }).strict(),
  z.object({
    type: z.literal("agent.failed"), conversationId: z.string().min(1).max(128),
    message: z.string().min(1).max(500)
  }).strict()
]);

export type AgentLifecycleEvent = z.infer<typeof agentLifecycleEventSchema>;

export const chatWireEventSchema = z.union([chatStreamEventSchema, agentLifecycleEventSchema]);
export type ChatWireEvent = z.infer<typeof chatWireEventSchema>;

export const chatHttpErrorSchema = z.object({
  error: z.string().min(1).max(500)
}).strict();

export type ChatHttpError = z.infer<typeof chatHttpErrorSchema>;
