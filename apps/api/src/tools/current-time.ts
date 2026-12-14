import { z } from "zod";
import type { ToolDefinition } from "./tool-types.js";

const currentTimeInputSchema = z.object({
  timeZone: z.string().trim().min(1).max(80).default("UTC")
}).strict();

export const currentTimeTool: ToolDefinition<typeof currentTimeInputSchema> = {
  name: "get_current_time",
  description: "Get the current date and time in an IANA time zone, such as UTC or America/Sao_Paulo.",
  inputSchema: currentTimeInputSchema,
  permission: "read-only",
  execute: ({ timeZone }) => {
    const now = new Date();
    const localTime = new Intl.DateTimeFormat("en", {
      dateStyle: "full", timeStyle: "long", timeZone
    }).format(now);
    return { timeZone, iso: now.toISOString(), localTime };
  },
  summarize: (result) => `Checked the time in ${(result as { timeZone: string }).timeZone}.`
};
