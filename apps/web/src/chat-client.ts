import {
  chatHttpErrorSchema,
  chatStreamEventSchema,
  type ChatRequest,
  type ChatStreamEvent
} from "@wisp/shared";

export const CHAT_API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

export async function openChatStream(
  request: ChatRequest,
  signal: AbortSignal
): Promise<Response> {
  return fetch(`${CHAT_API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(request),
    signal
  });
}

export async function* readChatStream(response: Response): AsyncGenerator<ChatStreamEvent> {
  if (!response.body) throw new Error("Wisp returned an empty response.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });

      let frameEnd = findFrameEnd(buffer);
      while (frameEnd >= 0) {
        const frame = buffer.slice(0, frameEnd);
        buffer = buffer.slice(frameEnd + frameSeparatorLength(buffer, frameEnd));
        const event = parseFrame(frame);
        if (event) yield event;
        frameEnd = findFrameEnd(buffer);
      }

      if (done) break;
    }

    const finalEvent = parseFrame(buffer);
    if (finalEvent) yield finalEvent;
  } finally {
    reader.releaseLock();
  }
}

export async function readChatError(response: Response): Promise<string> {
  try {
    const error = chatHttpErrorSchema.parse(await response.json());
    return error.error;
  } catch {
    return "Wisp couldn't start a reply. Try again in a moment.";
  }
}

function findFrameEnd(buffer: string): number {
  const lf = buffer.indexOf("\n\n");
  const crlf = buffer.indexOf("\r\n\r\n");
  if (lf < 0) return crlf;
  if (crlf < 0) return lf;
  return Math.min(lf, crlf);
}

function frameSeparatorLength(buffer: string, frameEnd: number): number {
  return buffer.startsWith("\r\n\r\n", frameEnd) ? 4 : 2;
}

function parseFrame(frame: string): ChatStreamEvent | undefined {
  const data = frame.split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return undefined;
  return chatStreamEventSchema.parse(JSON.parse(data) as unknown);
}
