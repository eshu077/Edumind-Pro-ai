// OPTIONAL semantic embeddings. Off by default so the app runs on small free hosts.
// To enable: `npm i @xenova/transformers` in backend and set USE_LOCAL_EMBEDDINGS=true.
let embedderPromise = null;

function embeddingsEnabled() {
  return String(process.env.USE_LOCAL_EMBEDDINGS).toLowerCase() === "true";
}

async function getEmbedder() {
  if (!embedderPromise) {
    embedderPromise = import("@xenova/transformers").then(({ pipeline }) =>
      pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2")
    );
  }
  return embedderPromise;
}

async function embedText(text) {
  const embedder = await getEmbedder();
  const output = await embedder(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

async function embedBatch(texts) {
  const vectors = [];
  for (const t of texts) vectors.push(await embedText(t));
  return vectors;
}

// Vectors are L2-normalized, so a dot product equals cosine similarity.
function cosineSimilarity(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

module.exports = { embeddingsEnabled, embedText, embedBatch, cosineSimilarity };
