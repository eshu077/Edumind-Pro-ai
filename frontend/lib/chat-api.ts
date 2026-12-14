import { apiFetch, authedFetch, ApiError } from "./api";

export interface ChatSource {
  title: string;
  url?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  provider?: "groq" | "tavily";
  sources?: ChatSource[];
  createdAt?: string;
}

export interface Conversation {
  _id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ConversationSummary {
  _id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export async function listConversations() {
  const data = await apiFetch<{ conversations: ConversationSummary[] }>("/api/chat/conversations");
  return data.conversations;
}

export async function createConversation() {
  const data = await apiFetch<{ conversation: Conversation }>("/api/chat/conversations", { method: "POST" });
  return data.conversation;
}

export async function getConversation(id: string) {
  const data = await apiFetch<{ conversation: Conversation }>(`/api/chat/conversations/${id}`);
  return data.conversation;
}

export async function deleteConversation(id: string) {
  await apiFetch(`/api/chat/conversations/${id}`, { method: "DELETE" });
}

interface StreamHandlers {
  onTool?: (label: string) => void;
  onSources?: (sources: ChatSource[]) => void;
  onToken?: (text: string) => void;
  onActions?: (actions: { type: string; title: string; date: string }[]) => void;
  onDone?: (title: string) => void;
  onError?: (message: string) => void;
}

// Manual SSE parsing over fetch, since EventSource can't send an Authorization
// header or a POST body. Parses "event: x\ndata: {...}\n\n" frames as they arrive.
export async function streamMessage(conversationId: string, content: string, handlers: StreamHandlers) {
  let res: Response;
  try {
    res = await authedFetch(`/api/chat/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    });
  } catch (err) {
    handlers.onError?.(err instanceof ApiError ? err.message : "Request failed");
    return;
  }

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    handlers.onError?.(body?.message || `Request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";

      for (const frame of frames) {
        const lines = frame.split("\n");
        const eventLine = lines.find((l) => l.startsWith("event:"));
        const dataLine = lines.find((l) => l.startsWith("data:"));
        if (!eventLine || !dataLine) continue; // heartbeat comments
        const event = eventLine.replace("event:", "").trim();
        let data: any;
        try {
          data = JSON.parse(dataLine.replace("data:", "").trim());
        } catch {
          continue;
        }

        if (event === "tool") handlers.onTool?.(data.label);
        if (event === "sources") handlers.onSources?.(data.sources);
        if (event === "token") handlers.onToken?.(data.text);
        if (event === "actions") handlers.onActions?.(data.actions);
        if (event === "done") {
          finished = true;
          handlers.onDone?.(data.title);
        }
        if (event === "error") {
          finished = true;
          handlers.onError?.(data.message);
        }
      }
    }
  } catch {
    // connection dropped mid-stream; handled below
  }

  if (!finished) handlers.onError?.("The connection dropped before the answer finished. Please try again.");
}
