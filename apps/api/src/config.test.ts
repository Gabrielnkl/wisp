import { describe, expect, it } from "vitest";
import { parseConfig } from "./config.js";

describe("API configuration", () => {
  it("provides a selectable model and timeout without requiring a key in tests", () => {
    const config = parseConfig({});
    expect(config.OPENAI_MODEL).toBe("gpt-6-luna");
    expect(config.OPENAI_TIMEOUT_MS).toBe(45_000);
    expect(config.OPENAI_API_KEY).toBeUndefined();
    expect(config.AGENT_MAX_ITERATIONS).toBe(6);
    expect(config.AGENT_MAX_TOOL_CALLS).toBe(10);
    expect(config.AGENT_TIMEOUT_MS).toBe(90_000);
    expect(config.WISP_OWNER_ID).toBe("local");
  });

  it("rejects invalid ports and timeout values", () => {
    expect(() => parseConfig({ API_PORT: "0" })).toThrow();
    expect(() => parseConfig({ OPENAI_TIMEOUT_MS: "100" })).toThrow();
    expect(() => parseConfig({ AGENT_MAX_ITERATIONS: "11" })).toThrow();
  });

  it("trims a configured API key", () => {
    expect(parseConfig({ OPENAI_API_KEY: "  test-key  " }).OPENAI_API_KEY).toBe("test-key");
  });
});
