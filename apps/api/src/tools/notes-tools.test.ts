import { describe, expect, it, vi } from "vitest";
import { createNoteTool, listNotesTool } from "./notes-tools.js";
import type { NotesRepository } from "../notes/notes-repository.js";
import type { ToolContext } from "./tool-types.js";

const now = new Date("2026-12-14T12:00:00.000Z");
const repository: NotesRepository = {
  create: vi.fn(async (ownerId, input) => ({
    id: "note-1", ownerId, ...input, createdAt: now, updatedAt: now
  })),
  list: vi.fn(async (ownerId) => [{
    id: "note-1", ownerId, title: "Weekend idea", content: "A listening room in a bookshop.", createdAt: now, updatedAt: now
  }])
};
const context: ToolContext = {
  ownerId: "owner-a",
  signal: new AbortController().signal,
  notesRepository: repository
};

describe("persistent note tools", () => {
  it("creates a note in the server-selected owner scope", async () => {
    const input = createNoteTool.inputSchema.parse({ title: "Weekend idea", content: "A listening room in a bookshop." });
    const result = await createNoteTool.execute(input, context) as { id: string; title: string };
    expect(result).toMatchObject({ id: "note-1", title: "Weekend idea" });
    expect(repository.create).toHaveBeenCalledWith("owner-a", input);
    expect(createNoteTool.permission).toBe("reversible");
  });

  it("lists only through the owner-scoped repository with a bounded limit", async () => {
    const input = listNotesTool.inputSchema.parse({ query: "bookshop", limit: 3 });
    const result = await listNotesTool.execute(input, context) as { notes: Array<{ title: string }> };
    expect(result.notes[0]?.title).toBe("Weekend idea");
    expect(repository.list).toHaveBeenCalledWith("owner-a", input);
    expect(listNotesTool.permission).toBe("read-only");
  });

  it("rejects oversized note input", () => {
    expect(createNoteTool.inputSchema.safeParse({ title: "x".repeat(121), content: "text" }).success).toBe(false);
    expect(createNoteTool.inputSchema.safeParse({ title: "title", content: "x".repeat(5_001) }).success).toBe(false);
  });
});
