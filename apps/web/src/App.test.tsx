import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

function event(type: string, payload: object): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify({ type, ...payload })}\n\n`);
}

function completeResponse(content: string): Response {
  const payload = [
    event("delta", { content }),
    event("done", { conversationId: "conversation-test" })
  ];
  return new Response(new ReadableStream({
    start(controller) {
      payload.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    }
  }), { headers: { "content-type": "text/event-stream" } });
}

describe("Wisp conversation interface", () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("sends on Enter, shows streamed text, carries history, and starts fresh", async () => {
    const user = userEvent.setup();
    const requests: Array<{ conversationId: string; message: string; history: Array<{ role: string; content: string }> }> = [];
    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as typeof requests[number];
      requests.push(body);
      if (requests.length > 1) return completeResponse("That sounds like a useful constraint to design around.");
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) { streamController = controller; }
      }), { headers: { "content-type": "text/event-stream" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);

    const composer = screen.getByRole("textbox", { name: "Write a message" });
    await user.type(composer, "I want to make a place people remember");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByText("WISP IS ON IT")).toBeTruthy();
    expect((composer as HTMLTextAreaElement).disabled).toBe(true);

    act(() => {
      streamController?.enqueue(event("agent.started", { conversationId: requests[0]?.conversationId }));
      streamController?.enqueue(event("agent.thinking", { activity: "Exploring the request" }));
      streamController?.enqueue(event("tool.call.started", {
        callId: "calc-1", toolName: "calculator", label: "Using the calculator"
      }));
      streamController?.enqueue(event("tool.call.completed", {
        callId: "calc-1", toolName: "calculator", summary: "Calculated 4."
      }));
      streamController?.enqueue(event("delta", { content: "A tiny bookshop " }));
    });
    expect(await screen.findByText("Using the calculator")).toBeTruthy();
    expect(await screen.findByText("Calculated 4.")).toBeTruthy();
    expect(await screen.findByText("A tiny bookshop", { exact: false })).toBeTruthy();
    act(() => {
      streamController?.enqueue(event("delta", { content: "with a listening room." }));
      streamController?.enqueue(event("done", { conversationId: requests[0]?.conversationId }));
      streamController?.close();
    });
    expect(await screen.findByText("A tiny bookshop with a listening room.")).toBeTruthy();

    await user.type(composer, "Could it work in a smaller space?");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(requests[1]?.history).toEqual([
      { role: "user", content: "I want to make a place people remember" },
      { role: "assistant", content: "A tiny bookshop with a listening room." }
    ]);

    await user.click(screen.getByRole("button", { name: /New conversation/ }));
    expect(screen.getByRole("heading", { name: /What have you been thinking about/ })).toBeTruthy();
    expect(screen.queryByText("A tiny bookshop with a listening room.")).toBeNull();
  });

  it("shows API errors clearly and leaves the composer available", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ error: "Chat is not configured. Add OPENAI_API_KEY." }),
      { status: 503, headers: { "content-type": "application/json" } }
    )));
    render(<App />);
    const composer = screen.getByRole("textbox", { name: "Write a message" });
    await user.type(composer, "What if I opened a tiny cinema?");
    fireEvent.submit(composer.closest("form")!);
    expect((await screen.findByRole("alert")).textContent).toContain("Add OPENAI_API_KEY");
    expect((composer as HTMLTextAreaElement).disabled).toBe(false);
  });
});
