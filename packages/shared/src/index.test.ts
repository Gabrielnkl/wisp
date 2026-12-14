import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "./index.js";

describe("healthResponseSchema", () => {
  it("accepts a valid API health response", () => {
    expect(healthResponseSchema.safeParse({
      status: "ok", service: "wisp-api", timestamp: "2026-01-01T00:00:00.000Z"
    }).success).toBe(true);
  });

  it("rejects an unexpected service status", () => {
    expect(healthResponseSchema.safeParse({
      status: "healthy", service: "wisp-api", timestamp: "2026-01-01T00:00:00.000Z"
    }).success).toBe(false);
  });
});
