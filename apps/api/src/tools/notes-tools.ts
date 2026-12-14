import { z } from "zod";
import type { ToolDefinition } from "./tool-types.js";

const createNoteInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(5_000)
}).strict();

export const createNoteTool: ToolDefinition<typeof createNoteInputSchema> = {
  name: "create_note",
  description: "Save a note the user explicitly asked to keep for later.",
  inputSchema: createNoteInputSchema,
  permission: "reversible",
  async execute(input, context) {
    if (!context.notesRepository) throw new Error("Note storage is not available");
    const note = await context.notesRepository.create(context.ownerId, input);
    return {
      id: note.id,
      title: note.title,
      content: note.content,
      createdAt: note.createdAt.toISOString()
    };
  },
  summarize: (result) => `Saved “${(result as { title: string }).title}” to notes.`
};

const listNotesInputSchema = z.object({
  query: z.string().trim().min(1).max(120).optional(),
  limit: z.number().int().min(1).max(10).default(5)
}).strict();

export const listNotesTool: ToolDefinition<typeof listNotesInputSchema> = {
  name: "list_notes",
  description: "Find notes the user has saved, optionally matching a phrase.",
  inputSchema: listNotesInputSchema,
  permission: "read-only",
  async execute(input, context) {
    if (!context.notesRepository) throw new Error("Note storage is not available");
    const notes = await context.notesRepository.list(context.ownerId, input);
    return {
      notes: notes.map((note) => ({
        id: note.id,
        title: note.title,
        content: note.content.slice(0, 1_200),
        contentTruncated: note.content.length > 1_200,
        createdAt: note.createdAt.toISOString()
      }))
    };
  },
  summarize: (result) => {
    const count = (result as { notes: unknown[] }).notes.length;
    return `Found ${count} saved note${count === 1 ? "" : "s"}.`;
  }
};
