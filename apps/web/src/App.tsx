import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatHistoryMessage } from "@wisp/shared";
import { openChatStream, readChatError, readChatStream } from "./chat-client";

type Message = ChatHistoryMessage;
type ToolActivity = {
  callId: string;
  toolName: string;
  label: string;
  state: "running" | "completed" | "failed";
  detail?: string;
};
type ConversationMessage = Message & { activities?: ToolActivity[] };

const suggestions = ["I want to make something beautiful", "Help me imagine a different kind of weekend"];

function newConversationId(): string {
  return globalThis.crypto.randomUUID();
}

function updateLastAssistant(
  messages: ConversationMessage[],
  update: (message: ConversationMessage) => ConversationMessage
): ConversationMessage[] {
  let index = -1;
  for (let candidate = messages.length - 1; candidate >= 0; candidate -= 1) {
    if (messages[candidate]?.role === "assistant") { index = candidate; break; }
  }
  if (index < 0) return messages;
  const updated = [...messages];
  updated[index] = update(messages[index]!);
  return updated;
}

function updateToolActivity(
  messages: ConversationMessage[],
  callId: string,
  changes: Pick<ToolActivity, "state" | "detail">
): ConversationMessage[] {
  return updateLastAssistant(messages, (assistant) => ({
    ...assistant,
    activities: (assistant.activities ?? []).map((activity) =>
      activity.callId === callId ? { ...activity, ...changes } : activity
    )
  }));
}

export default function App() {
  const [conversationId, setConversationId] = useState(newConversationId);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activityLabel, setActivityLabel] = useState("HERE WITH YOU");
  const controllerRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  function startNewConversation() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    sendingRef.current = false;
    setConversationId(newConversationId());
    setMessages([]);
    setDraft("");
    setError(null);
    setActivityLabel("HERE WITH YOU");
    setIsSending(false);
    inputRef.current?.focus();
  }

  async function sendMessage(rawMessage: string) {
    const message = rawMessage.trim();
    if (!message || sendingRef.current) return;

    sendingRef.current = true;
    setIsSending(true);
    setDraft("");
    setError(null);
    setActivityLabel("WISP IS ON IT");

    const history: Message[] = [];
    let contextSize = message.length;
    for (const item of messages.slice(-40).reverse()) {
      if (contextSize + item.content.length > 50_000) break;
      history.unshift({ role: item.role, content: item.content });
      contextSize += item.content.length;
    }
    const conversation = conversationId;
    setMessages((current) => [...current, { role: "user", content: message }, { role: "assistant", content: "", activities: [] }]);

    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const response = await openChatStream({ conversationId: conversation, message, history }, controller.signal);
      if (!response.ok) throw new Error(await readChatError(response));

      let completed = false;
      for await (const event of readChatStream(response)) {
        if (event.type === "delta") {
          setMessages((current) => current.map((item, index) =>
            index === current.length - 1 && item.role === "assistant"
              ? { ...item, content: item.content + event.content }
              : item
          ));
        } else if (event.type === "agent.started") {
          setActivityLabel("WISP IS ON IT");
        } else if (event.type === "agent.thinking") {
          setActivityLabel(event.activity.toUpperCase());
        } else if (event.type === "tool.call.started") {
          setActivityLabel(event.label.toUpperCase());
          setMessages((current) => updateLastAssistant(current, (assistant) => ({
            ...assistant,
            activities: [...(assistant.activities ?? []), {
              callId: event.callId, toolName: event.toolName, label: event.label, state: "running"
            }]
          })));
        } else if (event.type === "tool.call.completed") {
          setActivityLabel("PUTTING IT TOGETHER");
          setMessages((current) => updateToolActivity(current, event.callId, {
            state: "completed", detail: event.summary
          }));
        } else if (event.type === "tool.call.failed") {
          setActivityLabel("ADJUSTING COURSE");
          setMessages((current) => updateToolActivity(current, event.callId, {
            state: "failed", detail: event.message
          }));
        } else if (event.type === "agent.completed") {
          if (event.conversationId !== conversation) throw new Error("This reply belongs to a different conversation.");
          completed = true;
          setActivityLabel("HERE WITH YOU");
        } else if (event.type === "agent.failed") {
          setActivityLabel("NEEDS ANOTHER TRY");
          throw new Error(event.message);
        } else if (event.type === "error") {
          throw new Error(event.message);
        } else if (event.type === "done") {
          if (event.conversationId !== conversation) throw new Error("This reply belongs to a different conversation.");
          completed = true;
        }
      }
      if (!completed) throw new Error("Wisp's reply ended unexpectedly. Try again.");
    } catch (cause) {
      if (!controller.signal.aborted) {
        const messageText = cause instanceof Error ? cause.message : "Wisp couldn't finish that reply. Try again.";
        setError(messageText);
        setMessages((current) => {
          const last = current.at(-1);
          return last?.role === "assistant" && !last.content ? current.slice(0, -1) : current;
        });
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        sendingRef.current = false;
        setIsSending(false);
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(draft);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(draft);
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Wisp home" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark" aria-hidden="true">✳</span><span>wisp</span>
        </a>
        <div className="topbar-actions">
          <span className="presence"><span className="presence-light" />{isSending ? activityLabel : "HERE WITH YOU"}</span>
          <button className="new-chat" type="button" aria-label="New conversation" onClick={startNewConversation}>
            <span aria-hidden="true">＋</span><span className="new-chat-label">New conversation</span>
          </button>
        </div>
      </header>

      <section className={`conversation ${messages.length === 0 ? "conversation-empty" : ""}`} aria-label="Conversation">
        {messages.length === 0 ? (
          <div className="welcome">
            <div className="orb" aria-hidden="true">✳</div>
            <p className="eyebrow">A LITTLE SPACE TO IMAGINE</p>
            <h1>What have you been<br /><em>thinking about?</em></h1>
            <p className="intro">A passing idea, a big what-if, something you want to make real.<br className="desktop-break" /> Start anywhere. We’ll find the interesting part together.</p>
            <div className="suggestions" aria-label="Try a conversation starter">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => void sendMessage(suggestion)}>{suggestion}<span aria-hidden="true">↗</span></button>
              ))}
            </div>
          </div>
        ) : (
          <div className="message-list" aria-live="polite" aria-relevant="additions text">
            {messages.map((message, index) => (
              <article className={`message message-${message.role}`} key={`${index}-${message.role}`}>
                {message.role === "assistant" && <span className="message-sigil" aria-hidden="true">✳</span>}
                <div className="message-content">
                  <span className="message-author">{message.role === "assistant" ? "Wisp" : "You"}</span>
                  {message.content ? <p>{message.content}</p> : isSending && index === messages.length - 1 ? <span className="thinking">Let me find the thread<span>…</span></span> : null}
                  {message.role === "assistant" && isSending && index === messages.length - 1 && message.content.length > 0 && <span className="stream-cursor" aria-label="Wisp is still responding" />}
                  {message.role === "assistant" && message.activities && message.activities.length > 0 && (
                    <div className="tool-activities" aria-label="Wisp activity">
                      {message.activities.map((activity) => (
                        <div className={`tool-activity tool-${activity.state}`} key={activity.callId}>
                          <span className="tool-activity-mark" aria-hidden="true">{activity.state === "completed" ? "✓" : activity.state === "failed" ? "!" : "·"}</span>
                          <span className="tool-activity-label">{activity.label}</span>
                          {activity.detail && <span className="tool-activity-detail">{activity.detail}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </section>

      <div className="composer-area">
        {error && <p className="error-message" role="alert">{error}</p>}
        <form className="composer" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="message">Write a message</label>
          <textarea
            ref={inputRef}
            id="message"
            rows={1}
            maxLength={8_000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Tell me what’s on your mind…"
            disabled={isSending}
          />
          <button className="send-button" type="submit" aria-label="Send message" disabled={isSending || !draft.trim()}>
            {isSending ? <span className="send-spinner" aria-label="Sending" /> : <span aria-hidden="true">↗</span>}
          </button>
        </form>
        <p className="composer-note">Ideas stay in this conversation. Wisp will show you when it uses a tool.</p>
      </div>
    </main>
  );
}
