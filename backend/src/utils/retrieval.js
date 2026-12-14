// Document retrieval. Default is BM25 keyword ranking: instant, no model download,
// and light enough for a free 512MB host. If USE_LOCAL_EMBEDDINGS=true (and the
// optional @xenova/transformers package is installed) chunks also get vectors and
// semantic search is used instead.
const { embeddingsEnabled, embedText, cosineSimilarity } = require("./embeddings");

const STOPWORDS = new Set(
  "a an and are as at be but by for from has have how i if in into is it its of on or that the their then there these this to was were what when where which who why will with you your do does did can could should would about tell me my please explain give".split(
    " "
  )
);

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)); // crude plural stemming
}

function bm25Rank(chunks, query, topK) {
  const queryTerms = [...new Set(tokenize(query))];
  if (queryTerms.length === 0 || chunks.length === 0) return [];

  const docs = chunks.map((c) => {
    const tokens = tokenize(c.text);
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    return { chunk: c, tf, len: tokens.length || 1 };
  });
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / docs.length;

  const df = new Map();
  for (const term of queryTerms) {
    df.set(term, docs.reduce((n, d) => n + (d.tf.has(term) ? 1 : 0), 0));
  }

  const k1 = 1.4;
  const b = 0.75;
  const scored = docs.map((d) => {
    let score = 0;
    for (const term of queryTerms) {
      const f = d.tf.get(term) || 0;
      if (!f) continue;
      const n = df.get(term);
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avgLen)));
    }
    return { ...d.chunk, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, topK);
}

// docs: [{ originalName, chunks: [{ text, chunkIndex, embedding? }] }]
async function searchDocuments(docs, query, topK = 5) {
  const all = [];
  for (const doc of docs) {
    for (const c of doc.chunks || []) {
      all.push({ text: c.text, chunkIndex: c.chunkIndex, embedding: c.embedding, documentName: doc.originalName });
    }
  }
  if (all.length === 0) return [];

  const hasVectors = embeddingsEnabled() && all.every((c) => c.embedding && c.embedding.length > 0);
  if (hasVectors) {
    try {
      const q = await embedText(query);
      return all
        .map((c) => ({ ...c, score: cosineSimilarity(q, c.embedding) }))
        .filter((c) => c.score > 0.2)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);
    } catch (err) {
      console.warn("[retrieval] embeddings failed, using keyword search:", err.message);
    }
  }
  return bm25Rank(all, query, topK);
}

module.exports = { searchDocuments, tokenize, bm25Rank };
