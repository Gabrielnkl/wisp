import { describe, expect, it, vi } from "vitest";
import { TavilySearchProvider, webSearchTool } from "./web-search.js";

describe("TavilySearchProvider", () => {
  it("sends a bounded search request and validates the response", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      results: [
        { title: "Wisp", url: "https://example.com/wisp", content: "A useful result", score: 0.9 },
        { title: "Extra", url: "https://example.com/extra", content: "Not requested" }
      ]
    }), { status: 200 }));
    const provider = new TavilySearchProvider("test-key", fetchMock);
    const results = await provider.search("Wisp tools", 1, new AbortController().signal);

    expect(results).toHaveLength(1);
    expect(results[0]?.title).toBe("Wisp");
    const [url, request] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.tavily.com/search");
    expect(JSON.parse(String(request?.body))).toMatchObject({ api_key: "test-key", max_results: 1, query: "Wisp tools" });
  });

  it("handles missing configuration without making a network call", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const provider = new TavilySearchProvider(undefined, fetchMock);
    await expect(provider.search("anything", 2, new AbortController().signal)).rejects.toThrow("not configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates public search inputs before calling the provider", async () => {
    const result = await webSearchTool.inputSchema.safeParseAsync({ query: "", maxResults: 20 });
    expect(result.success).toBe(false);
  });
});
