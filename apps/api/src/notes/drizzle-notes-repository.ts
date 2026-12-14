import { and, desc, eq, ilike, or } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "../db/schema.js";
import { notes } from "../db/schema.js";
import type { CreateNoteInput, ListNotesInput, NotesRepository } from "./notes-repository.js";

export class DrizzleNotesRepository implements NotesRepository {
  constructor(private readonly database: NodePgDatabase<typeof schema>) {}

  async create(ownerId: string, input: CreateNoteInput) {
    const [note] = await this.database.insert(notes).values({
      ownerId,
      title: input.title,
      content: input.content
    }).returning();
    if (!note) throw new Error("Note insert returned no row");
    return note;
  }

  async list(ownerId: string, input: ListNotesInput) {
    const query = input.query?.trim();
    const search = query
      ? or(ilike(notes.title, `%${escapeLike(query)}%`), ilike(notes.content, `%${escapeLike(query)}%`))
      : undefined;

    return this.database.select().from(notes)
      .where(search ? and(eq(notes.ownerId, ownerId), search) : eq(notes.ownerId, ownerId))
      .orderBy(desc(notes.createdAt))
      .limit(input.limit);
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
