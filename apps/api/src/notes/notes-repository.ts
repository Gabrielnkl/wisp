import type { NoteRecord } from "../db/schema.js";

export type CreateNoteInput = { title: string; content: string };
export type ListNotesInput = { query?: string; limit: number };

export interface NotesRepository {
  create(ownerId: string, input: CreateNoteInput): Promise<NoteRecord>;
  list(ownerId: string, input: ListNotesInput): Promise<NoteRecord[]>;
}
