import { describe, expect, it } from "vitest";
import { currentTimeTool } from "./current-time.js";
import type { ToolContext } from "./tool-types.js";

const context: ToolContext = { ownerId: "test", signal: new AbortController().signal };

describe("get_current_time tool", () => {
  it("returns an ISO timestamp and localizes it to the requested zone", () => {
    const input = currentTimeTool.inputSchema.parse({ timeZone: "America/Sao_Paulo" });
    const result = currentTimeTool.execute(input, context) as { timeZone: string; iso: string; localTime: string };
    expect(result.timeZone).toBe("America/Sao_Paulo");
    expect(Number.isNaN(Date.parse(result.iso))).toBe(false);
    expect(result.localTime).toContain(String(new Date().getFullYear()));
  });
});
