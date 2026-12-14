// Single place that talks to Groq. Everything else (tutor agent, roadmaps,
// quizzes, notes, career plans, document Q&A) goes through these helpers so
// model choice, fallbacks, and error handling live in one spot.
const groq = require("../config/groq");

// Order matters: first available one wins. Override the first choice with GROQ_MODEL.
// (llama-3.3-70b-versatile / llama-3.1-8b-instant are listed as enterprise-tier
// on Groq now, so they come last; they're only used if the gpt-oss models fail.)
const DEFAULT_ORDER = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
];

let modelCache = { at: 0, order: null };
const cooldowns = new Map(); // model -> timestamp until which it's skipped after a 429

function markRateLimited(model, err) {
  const retryAfter = Number(err?.headers?.["retry-after"]);
  const ms = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 5 * 60 * 1000) : 60 * 1000;
  cooldowns.set(model, Date.now() + ms);
}

async function modelCandidates() {
  const preferred = [process.env.GROQ_MODEL, ...DEFAULT_ORDER].filter(Boolean);
  const unique = [...new Set(preferred)];
  if (modelCache.order && Date.now() - modelCache.at < 60 * 60 * 1000) return withoutCooldown(modelCache.order);

  let order = unique;
  try {
    // Ask Groq which models this key can actually use, so a retired model never breaks the app.
    const list = await groq.models.list();
    const ids = new Set((list.data || []).map((m) => m.id));
    const available = unique.filter((id) => ids.has(id));
    if (available.length > 0) order = available;
  } catch {
    // Listing failed (bad key, network). Fall back to the static order; the real call will surface the error.
  }
  modelCache = { at: Date.now(), order };
  return withoutCooldown(order);
}

// Skip models that just returned 429, unless that would leave nothing to try.
function withoutCooldown(order) {
  const now = Date.now();
  const ready = order.filter((m) => (cooldowns.get(m) || 0) <= now);
  return ready.length ? ready : order;
}

function msgOf(err) {
  return err?.error?.error?.message || err?.error?.message || err?.message || "";
}

function isGptOss(model) {
  return model.startsWith("openai/gpt-oss");
}

function buildParams(model, { messages, tools, temperature, maxTokens, effort, stream, json }) {
  const params = { model, messages, temperature, max_completion_tokens: maxTokens, stream: Boolean(stream) };
  if (tools && tools.length) {
    params.tools = tools;
    params.tool_choice = "auto";
  }
  if (json) params.response_format = { type: "json_object" };
  if (isGptOss(model)) {
    params.reasoning_effort = effort;
    params.include_reasoning = false;
  }
  return params;
}

const OPTIONAL_KEYS = ["reasoning_effort", "include_reasoning"];

// One call, with a single retry that strips optional params if Groq rejects them.
async function createOnce(params) {
  try {
    return await groq.chat.completions.create(params);
  } catch (err) {
    const hasOptional = OPTIONAL_KEYS.some((k) => k in params);
    if (err.status === 400 && hasOptional && !/tool_use_failed|failed_generation|response_format|json/i.test(msgOf(err))) {
      const trimmed = { ...params };
      OPTIONAL_KEYS.forEach((k) => delete trimmed[k]);
      return groq.chat.completions.create(trimmed);
    }
    throw err;
  }
}

function shouldFailover(err) {
  if (/tool_use_failed|failed_generation/i.test(msgOf(err))) return false;
  if ([403, 404, 429, 500, 502, 503, 504].includes(err.status)) return true;
  if (err.status === 400 && /model|decommission|does not exist|not supported|not available/i.test(msgOf(err))) return true;
  return false;
}

function friendlyError(err) {
  const message = msgOf(err);
  if (err?.status === 401) return "The Groq API key is missing or invalid. Check GROQ_API_KEY on the server.";
  if (err?.status === 429) return "Groq's free-tier rate limit was hit. Wait a minute and try again.";
  if (err?.status === 413 || /too large|context length|reduce the length/i.test(message)) {
    return "That request was too large for the model. Try a shorter message or fewer documents.";
  }
  if (/tool_use_failed|failed_generation/i.test(message)) return "The AI had trouble using its tools. Please try again.";
  if (err?.isAiError) return err.message;
  return "The AI service had a problem. Please try again in a moment.";
}

async function completeText({ messages, temperature = 0.5, maxTokens = 2048, effort = "low", json = false }) {
  const candidates = await modelCandidates();
  let lastErr;
  for (const model of candidates) {
    try {
      let params = buildParams(model, { messages, temperature, maxTokens, effort, json });
      let res;
      try {
        res = await createOnce(params);
      } catch (err) {
        // Some models reject JSON mode; retry without it and rely on loose parsing.
        if (json && err.status === 400 && /response_format|json/i.test(msgOf(err))) {
          params = buildParams(model, { messages, temperature, maxTokens, effort, json: false });
          res = await createOnce(params);
        } else {
          throw err;
        }
      }
      return res.choices?.[0]?.message?.content || "";
    } catch (err) {
      lastErr = err;
      if (!shouldFailover(err)) throw err;
      if (err.status === 429) markRateLimited(model, err);
      console.warn(`[llm] ${model} failed (${err.status || "no status"}): ${msgOf(err).slice(0, 160)} — trying next model`);
    }
  }
  throw lastErr;
}

function parseJsonLoose(text) {
  let t = String(text || "").trim();
  t = t.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("No JSON object found");
    const slice = t.slice(start, end + 1).replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(slice);
  }
}

async function completeJson({ system, prompt, temperature = 0.5, maxTokens = 4096, effort = "low" }) {
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });

  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await completeText({ messages, temperature, maxTokens, effort, json: true });
    try {
      return parseJsonLoose(text);
    } catch {
      messages.push(
        { role: "assistant", content: text || "(empty)" },
        { role: "user", content: "That was not valid JSON. Reply again with ONLY the JSON object — no commentary, no code fences." }
      );
    }
  }
  const err = new Error("The AI didn't return usable JSON. Please try again.");
  err.isAiError = true;
  throw err;
}

// Streaming call that also understands tool calls. Text tokens are forwarded
// through onToken as they arrive; tool-call fragments are assembled and returned.
async function streamCompletion({ messages, tools, temperature = 0.4, maxTokens = 2048, effort = "low", onToken }) {
  const candidates = await modelCandidates();
  let lastErr;
  for (const model of candidates) {
    let started = false;
    try {
      const params = buildParams(model, { messages, tools, temperature, maxTokens, effort, stream: true });
      const stream = await createOnce(params);
      let content = "";
      const calls = [];

      for await (const chunk of stream) {
        const delta = chunk.choices?.[0]?.delta;
        if (!delta) continue;
        if (delta.content) {
          started = true;
          content += delta.content;
          if (onToken) onToken(delta.content);
        }
        if (delta.tool_calls) {
          started = true;
          for (const tc of delta.tool_calls) {
            const i = tc.index ?? 0;
            calls[i] = calls[i] || { id: "", name: "", arguments: "" };
            if (tc.id) calls[i].id = tc.id;
            if (tc.function?.name && !calls[i].name) calls[i].name = tc.function.name;
            if (tc.function?.arguments) calls[i].arguments += tc.function.arguments;
          }
        }
      }

      const toolCalls = calls
        .filter((c) => c && c.name)
        .map((c, i) => ({ ...c, id: c.id || `call_${Date.now()}_${i}` }));
      return { content, toolCalls, model };
    } catch (err) {
      lastErr = err;
      if (started || !shouldFailover(err)) throw err;
      if (err.status === 429) markRateLimited(model, err);
      console.warn(`[llm] ${model} failed (${err.status || "no status"}): ${msgOf(err).slice(0, 160)} — trying next model`);
    }
  }
  throw lastErr;
}

module.exports = { completeText, completeJson, streamCompletion, parseJsonLoose, friendlyError, msgOf };
