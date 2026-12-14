const Document = require("../models/Document");
const { extractText, getExtension } = require("../utils/extractText");
const { chunkText } = require("../utils/chunker");
const { embeddingsEnabled, embedBatch } = require("../utils/embeddings");
const { searchDocuments } = require("../utils/retrieval");
const { streamCompletion, friendlyError } = require("../ai/llm");

const TOP_K = 6;

const RAG_SYSTEM_PROMPT = `You are EduMind Pro AI's document assistant. Answer the user's question using ONLY
the numbered context excerpts below, taken from documents they uploaded. Cite the excerpt number inline like
[1], [2] for every claim you make. Format with Markdown. If the excerpts don't contain enough to answer, say
clearly that the uploaded documents don't cover it and suggest what to look for. Never fall back on outside
knowledge in this mode.`;

function sseWrite(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// POST /api/documents  (multipart, field name "file")
async function uploadDocument(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    const doc = await Document.create({
      user: req.user._id,
      originalName: req.file.originalname,
      fileType: getExtension(req.file.originalname),
      sizeBytes: req.file.size,
      status: "processing",
    });

    // Respond right away so the UI can show "processing" — extraction happens in
    // the background and the client polls for status.
    res.status(202).json({ success: true, document: doc.toSummary() });

    try {
      const rawText = await extractText(req.file.buffer, req.file.originalname);
      if (!rawText || !rawText.trim()) {
        throw new Error("No extractable text was found in this file (scanned PDFs without a text layer aren't supported).");
      }

      const chunks = chunkText(rawText);
      if (chunks.length === 0) {
        throw new Error("This file's text was too short to build a knowledge base from.");
      }

      const embeddings = embeddingsEnabled() ? await embedBatch(chunks) : null;

      doc.chunks = chunks.map((text, i) => ({
        text,
        chunkIndex: i,
        embedding: embeddings ? embeddings[i] : [],
      }));
      doc.chunkCount = chunks.length;
      doc.status = "ready";
      await doc.save();
    } catch (processErr) {
      console.error("Document processing failed:", processErr);
      doc.status = "failed";
      doc.errorMessage = processErr.message;
      await doc.save();
    }
  } catch (err) {
    next(err);
  }
}

// GET /api/documents
async function listDocuments(req, res, next) {
  try {
    const docs = await Document.find({ user: req.user._id }).select("-chunks").sort("-createdAt");
    res.json({ success: true, documents: docs.map((d) => d.toSummary()) });
  } catch (err) {
    next(err);
  }
}

// GET /api/documents/:id  (used for polling processing status)
async function getDocument(req, res, next) {
  try {
    const doc = await Document.findOne({ _id: req.params.id, user: req.user._id }).select("-chunks");
    if (!doc) return res.status(404).json({ success: false, message: "Document not found" });
    res.json({ success: true, document: doc.toSummary() });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/documents/:id
async function deleteDocument(req, res, next) {
  try {
    const result = await Document.deleteOne({ _id: req.params.id, user: req.user._id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// POST /api/documents/ask  { documentIds: string[], question: string }  — streams over SSE
async function askDocuments(req, res) {
  const question = String(req.body.question || "").trim();
  const { documentIds } = req.body;

  if (!question) {
    return res.status(400).json({ success: false, message: "Question is required" });
  }
  if (!Array.isArray(documentIds) || documentIds.length === 0) {
    return res.status(400).json({ success: false, message: "Select at least one document" });
  }

  const docs = await Document.find({
    _id: { $in: documentIds },
    user: req.user._id,
    status: "ready",
  }).lean();

  if (docs.length === 0) {
    return res.status(404).json({ success: false, message: "No ready documents found for those IDs" });
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  if (res.flushHeaders) res.flushHeaders();

  try {
    const hits = await searchDocuments(docs, question, TOP_K);

    if (hits.length === 0) {
      sseWrite(res, "sources", { sources: [] });
      const text = "I couldn't find anything about that in the selected documents. Try different keywords, or select more documents.";
      sseWrite(res, "token", { text });
      sseWrite(res, "done", {});
      return res.end();
    }

    const sources = hits.map((h, i) => ({ index: i + 1, documentName: h.documentName, chunkIndex: h.chunkIndex }));
    sseWrite(res, "sources", { sources });

    const context = hits.map((h, i) => `[${i + 1}] (from "${h.documentName}")\n${h.text}`).join("\n\n");

    await streamCompletion({
      messages: [
        { role: "system", content: `${RAG_SYSTEM_PROMPT}\n\nContext:\n${context}` },
        { role: "user", content: question },
      ],
      temperature: 0.2,
      maxTokens: 2000,
      effort: "medium",
      onToken: (text) => sseWrite(res, "token", { text }),
    });

    sseWrite(res, "done", {});
  } catch (err) {
    console.error("RAG stream error:", err?.status, err?.message);
    sseWrite(res, "error", { message: friendlyError(err) });
  } finally {
    res.end();
  }
}

module.exports = { uploadDocument, listDocuments, getDocument, deleteDocument, askDocuments };
