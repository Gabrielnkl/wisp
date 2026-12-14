import type { z } from "zod";
import type { NotesRepository } from "../notes/notes-repository.js";
import type { WebSearchProvider } from "./web-search.js";

export type PermissionClassification = "read-only" | "reversible" | "approval-required";

export type ToolContext = {
  ownerId: string;
  signal: AbortSignal;
  notesRepository?: NotesRepository;
  webSearchProvider?: WebSearchProvider;
};

export type ToolDefinition<TSchema extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  inputSchema: TSchema;
  permission: PermissionClassification;
  execute(input: z.output<TSchema>, context: ToolContext): Promise<unknown> | unknown;
  summarize(result: unknown): string;
};

export type ToolExecution =
  | { ok: true; content: string; summary: string }
  | { ok: false; content: string; message: string };

export type ToolAuthorization = {
  approvedCallIds?: ReadonlySet<string>;
};
