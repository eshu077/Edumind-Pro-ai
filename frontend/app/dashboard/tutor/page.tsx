"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, MicOff, Plus } from "lucide-react";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { MessageBubble } from "@/components/chat/message-bubble";
import { useSpeechRecognition } from "@/lib/use-speech-recognition";
import { cn } from "@/lib/utils";
import {
  listConversations,
  createConversation,
  getConversation,
  deleteConversation,
  streamMessage,
  type ConversationSummary,
  type ChatMessage,
} from "@/lib/chat-api";

const SUGGESTIONS = [
  "Explain how a TCP handshake works, with a diagram",
  "What changed in the latest Next.js release?",
  "Summarise my uploaded notes in 5 bullets",
  "Add 'revise DBMS normalisation' to my planner for tomorrow",
];

export default function AiTutorPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [activity, setActivity] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const speech = useSpeechRecognition((text) => setInput((prev) => (prev ? `${prev} ${text}` : text)));

  useEffect(() => {
    refreshConversations();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, activity]);

  async function refreshConversations() {
    try {
      setConversations(await listConversations());
    } catch {
      // The sidebar failing isn't fatal; chatting still works.
    }
  }

  async function handleSelect(id: string) {
    setActiveId(id);
    setError(null);
    setNotice(null);
    try {
      const conversation = await getConversation(id);
      setMessages(conversation.messages);
    } catch (err: any) {
      setError(err.message || "Couldn't open that conversation");
    }
  }

  function handleNew() {
    setActiveId(null);
    setMessages([]);
    setError(null);
    setNotice(null);
  }

  async function handleDelete(id: string) {
    await deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c._id !== id));
    if (id === activeId) handleNew();
  }

  async function handleSend(text?: string) {
    const content = (text ?? input).trim();
    if (!content || isStreaming) return;

    setError(null);
    setNotice(null);
    setInput("");
    setIsStreaming(true);
    setActivity("Thinking");

    let conversationId = activeId;
    if (!conversationId) {
      try {
        const conversation = await createConversation();
        conversationId = conversation._id;
        setActiveId(conversationId);
      } catch (err: any) {
        setError(err.message || "Couldn't start a conversation");
        setIsStreaming(false);
        setActivity(null);
        return;
      }
    }

    setMessages((prev) => [...prev, { role: "user", content }, { role: "assistant", content: "" }]);

    const patchLast = (fn: (m: ChatMessage) => ChatMessage) =>
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = fn(next[next.length - 1]);
        return next;
      });

    await streamMessage(conversationId, content, {
      onTool: (label) => setActivity(label),
      onSources: (sources) => patchLast((m) => ({ ...m, sources })),
      onToken: (t) => {
        setActivity(null);
        patchLast((m) => ({ ...m, content: m.content + t }));
      },
      onActions: (actions) => {
        const added = actions.filter((a) => a.type === "task_added");
        if (added.length) setNotice(`Added to your planner: ${added.map((a) => `${a.title} (${a.date})`).join(", ")}`);
      },
      onDone: () => {
        setIsStreaming(false);
        setActivity(null);
        refreshConversations();
      },
      onError: (message) => {
        setError(message);
        setIsStreaming(false);
        setActivity(null);
        // drop an empty assistant placeholder so the transcript stays clean
        setMessages((prev) => (prev.length && prev[prev.length - 1].role === "assistant" && !prev[prev.length - 1].content ? prev.slice(0, -1) : prev));
      },
    });
  }

  return (
    <div className="-m-6 flex h-[calc(100dvh-3.5rem)] md:-m-10 md:h-screen">
      <ChatSidebar conversations={conversations} activeId={activeId} onSelect={handleSelect} onNew={handleNew} onDelete={handleDelete} />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 items-center justify-between border-b border-border px-5">
          <h1 className="text-sm font-medium">AI Tutor</h1>
          <button onClick={handleNew} className="flex items-center gap-1.5 text-xs text-subtle hover:text-foreground md:hidden">
            <Plus className="h-3.5 w-3.5" /> New chat
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-8 px-5 py-8">
            {messages.length === 0 ? (
              <div className="pt-8">
                <h2 className="font-display text-3xl font-medium tracking-tight">What are you studying today?</h2>
                <p className="mt-2 max-w-md text-sm text-subtle">
                  It checks your uploaded documents and the web when it needs to, and shows which sources it used.
                </p>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleSend(s)}
                      className="rounded-lg border border-border px-3.5 py-3 text-left text-sm text-subtle transition-colors hover:border-accent hover:text-foreground"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => <MessageBubble key={i} message={m} />)
            )}

            {activity && (
              <p className="flex items-center gap-2 font-mono text-xs text-subtle">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                {activity}…
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-border p-4">
          <div className="mx-auto max-w-3xl">
            {notice && <p className="mb-2 text-xs text-success">{notice}</p>}
            {error && <p className="mb-2 text-sm text-danger">{error}</p>}
            <div className="flex items-end gap-2 rounded-xl border border-border bg-surface p-2 focus-within:border-accent">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask a question…"
                rows={1}
                className="max-h-40 min-h-[2.25rem] flex-1 resize-none bg-transparent px-2 py-2 text-sm placeholder:text-subtle focus:outline-none"
              />
              {speech.supported && (
                <button
                  onClick={() => (speech.isListening ? speech.stop() : speech.start())}
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                    speech.isListening ? "bg-danger/10 text-danger" : "text-subtle hover:bg-muted hover:text-foreground"
                  )}
                  aria-label={speech.isListening ? "Stop voice input" : "Start voice input"}
                  type="button"
                >
                  {speech.isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}
              <button
                onClick={() => handleSend()}
                disabled={isStreaming || !input.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-30"
                aria-label="Send message"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-center font-mono text-[10px] text-subtle">Enter to send, Shift+Enter for a new line</p>
          </div>
        </div>
      </div>
    </div>
  );
}
