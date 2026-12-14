import { apiFetch, authedFetch, ApiError } from "./api";

export interface DocumentSummary {
  id: string;
  originalName: string;
  fileType: string;
  status: "processing" | "ready" | "failed";
  errorMessage?: string;
  chunkCount: number;
  createdAt: string;
}

export async function listDocuments() {
  const data = await apiFetch<{ documents: DocumentSummary[] }>("/api/documents");
  return data.documents;
}

export async function getDocument(id: string) {
  const data = await apiFetch<{ document: DocumentSummary }>(`/api/documents/${id}`);
  return data.document;
}

export async function deleteDocument(id: string) {
  await apiFetch(`/api/documents/${id}`, { method: "DELETE" });
}

// Multipart upload can't use apiFetch's JSON defaults; the browser sets the multipart boundary itself.
export async function uploadDocument(file: File): Promise<DocumentSummary> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await authedFetch("/api/documents", { method: "POST", body: formData });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.message || `Upload failed (${res.status})`, res.status);
  return body.document;
}

export interface RagSource {
  index: number;
  documentName: string;
  chunkIndex: number;
}

interface AskHandlers {
  onSources?: (sources: RagSource[]) => void;
  onToken?: (text: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
}

export async function streamAsk(documentIds: string[], question: string, handlers: AskHandlers) {
  let res: Response;
  try {
    res = await authedFetch("/api/documents/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentIds, question }),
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
        if (!eventLine || !dataLine) continue;
        const event = eventLine.replace("event:", "").trim();
        let data: any;
        try {
          data = JSON.parse(dataLine.replace("data:", "").trim());
        } catch {
          continue;
        }

        if (event === "sources") handlers.onSources?.(data.sources);
        if (event === "token") handlers.onToken?.(data.text);
        if (event === "done") {
          finished = true;
          handlers.onDone?.();
        }
        if (event === "error") {
          finished = true;
          handlers.onError?.(data.message);
        }
      }
    }
  } catch {
    // dropped connection; handled below
  }

  if (!finished) handlers.onError?.("The connection dropped before the answer finished. Please try again.");
}
