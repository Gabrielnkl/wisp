import { describe, expect, it, vi } from "vitest";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "../db/schema.js";
import { DrizzleNotesRepository } from "./drizzle-notes-repository.js";

describe("DrizzleNotesRepository", () => {
  it("inserts notes with server-selected ownership and lists within that owner scope", async () => {
    const now = new Date("2026-12-14T12:00:00.000Z");
    const row = {
      id: "note-1", ownerId: "owner-a", title: "A thought", content: "Keep this.", createdAt: now, updatedAt: now
    };
    const returning = vi.fn().mockResolvedValue([row]);
    const values = vi.fn(() => ({ returning }));
    const insert = vi.fn(() => ({ values }));
    const limit = vi.fn().mockResolvedValue([row]);
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const database = { insert, select } as unknown as NodePgDatabase<typeof schema>;
    const repository = new DrizzleNotesRepository(database);

    expect(await repository.create("owner-a", { title: "A thought", content: "Keep this." })).toEqual(row);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(values).toHaveBeenCalledWith({ ownerId: "owner-a", title: "A thought", content: "Keep this." });

    expect(await repository.list("owner-a", { query: "thought", limit: 4 })).toEqual([row]);
    expect(select).toHaveBeenCalledTimes(1);
    expect(where).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledWith(4);
  });
});
