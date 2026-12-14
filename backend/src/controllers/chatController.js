const Conversation = require("../models/Conversation");
const Document = require("../models/Document");
const { streamCompletion, friendlyError } = require("../ai/llm");
const { buildTools, runTool, LABELS, todayInTz, TIMEZONE } = require("../ai/tools");

const HISTORY_WINDOW = 12; // most recent messages sent for context
const MAX_HISTORY_CHARS = 3000; // trim very long old messages to protect free-tier token limits
const MAX_AGENT_STEPS = 4;

function buildSystemPrompt({ user, docs, hasWeb }) {
  const firstName = (user.name || "there").split(" ")[0];
  const today = new Date().toLocaleDateString("en-US", {
    timeZone: TIMEZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const docList = docs.length
    ? docs.map((d) => `"${d.originalName}"`).join(", ")
    : "none uploaded yet";

  return `You are the AI Tutor inside EduMind Pro AI, helping ${firstName}. Today is ${today} (${todayInTz()}).

How to teach:
- Lead with the direct answer, then explain. Match depth to the question; use a small worked example when it helps.
- Use Markdown. Short headings and lists for long answers, tables for comparisons, fenced code blocks with a language tag for code.
- Write math in LaTeX ($inline$ and $$display$$). Add a \`\`\`mermaid diagram (flowchart, sequence, mindmap) only when it genuinely clarifies something.
- No filler openers ("Great question!") and don't restate the question. Ask one short clarifying question only if the request is truly ambiguous.

Tools:
- The user's uploaded documents: ${docList}. When they mention their notes/document/PDF/file, or their documents probably hold the answer, call search_documents first.
- ${hasWeb ? "Call search_web for anything recent or likely to have changed (news, latest versions, prices, events, research). Don't guess those." : "Live web search is not available right now, so say so if asked about recent events."}
- Don't use tools for stable concepts you already know well.
- Call add_study_task only when the user explicitly asks to schedule or add something. Convert relative dates (tomorrow, next Monday) to YYYY-MM-DD using today's date.

Citations and honesty:
- When you use a tool result, cite it inline with its number like [1]. Only cite numbers that tools returned; never invent sources or URLs.
- If the tools return nothing useful, say that plainly. If you're unsure, say so and give your best reasoning.`;
}

function sseWrite(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// GET /api/chat/conversations
async function listConversations(req, res, next) {
  try {
    const conversations = await Conversation.find({ user: req.user._id })
      .select("title createdAt updatedAt")
      .sort("-updatedAt")
      .limit(100);
    res.json({ success: true, conversations });
  } catch (err) {
    next(err);
  }
}

// POST /api/chat/conversations
async function createConversation(req, res, next) {
  try {
    const conversation = await Conversation.create({ user: req.user._id, title: "New chat", messages: [] });
    res.status(201).json({ success: true, conversation });
  } catch (err) {
    next(err);
  }
}

// GET /api/chat/conversations/:id
async function getConversation(req, res, next) {
  try {
    const conversation = await Conversation.findOne({ _id: req.params.id, user: req.user._id });
    if (!conversation) return res.status(404).json({ success: false, message: "Conversation not found" });
    res.json({ success: true, conversation });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/chat/conversations/:id
async function deleteConversation(req, res, next) {
  try {
    const result = await Conversation.deleteOne({ _id: req.params.id, user: req.user._id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: "Conversation not found" });
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// POST /api/chat/conversations/:id/messages  — streams the reply over SSE
async function sendMessage(req, res) {
  const content = String(req.body.content || "").trim();

  if (!content) {
    return res.status(400).json({ success: false, message: "Message content is required" });
  }
  if (content.length > 8000) {
    return res.status(400).json({ success: false, message: "Message is too long (8000 characters max)" });
  }

  const conversation = await Conversation.findOne({ _id: req.params.id, user: req.user._id });
  if (!conversation) {
    return res.status(404).json({ success: false, message: "Conversation not found" });
  }

  conversation.messages.push({ role: "user", content });
  if (conversation.messages.length === 1) {
    conversation.title = content.slice(0, 60);
  }
  await conversation.save();

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  if (res.flushHeaders) res.flushHeaders();

  let aborted = false;
  req.on("close", () => {
    aborted = true;
  });
  // Keeps proxies (Render, Vercel) from closing the stream while a tool is running.
  const heartbeat = setInterval(() => {
    if (!aborted) res.write(": ping\n\n");
  }, 15000);

  const ctx = { user: req.user, sources: [], actions: [], usedWeb: false };
  let finalText = "";

  try {
    const docs = await Document.find({ user: req.user._id, status: "ready" }).select("originalName").lean();
    const hasWeb = Boolean(process.env.TAVILY_API_KEY);
    const tools = buildTools({ hasDocs: docs.length > 0, hasWeb });

    const history = conversation.messages.slice(-HISTORY_WINDOW).map((m) => ({
      role: m.role,
      content: m.content.length > MAX_HISTORY_CHARS ? m.content.slice(0, MAX_HISTORY_CHARS) + "…" : m.content,
    }));
    const messages = [{ role: "system", content: buildSystemPrompt({ user: req.user, docs, hasWeb }) }, ...history];

    let toolsDisabled = false;
    let needSeparator = false;

    for (let step = 0; step < MAX_AGENT_STEPS && !aborted; step++) {
      const lastStep = step === MAX_AGENT_STEPS - 1;
      let result;
      try {
        result = await streamCompletion({
          messages,
          tools: toolsDisabled || lastStep ? undefined : tools,
          temperature: 0.4,
          maxTokens: 2500,
          effort: "medium",
          onToken: (t) => {
            const text = needSeparator ? "\n\n" + t : t;
            needSeparator = false;
            finalText += text;
            if (!aborted) sseWrite(res, "token", { text });
          },
        });
      } catch (err) {
        // Models occasionally emit a malformed tool call. Retry this step as a plain answer.
        if (/tool_use_failed|failed_generation/i.test(String(err?.message)) && !toolsDisabled) {
          toolsDisabled = true;
          step -= 1;
          continue;
        }
        throw err;
      }

      if (!result.toolCalls.length) break;

      if (result.content) needSeparator = true;
      messages.push({
        role: "assistant",
        content: result.content || null,
        tool_calls: result.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: tc.arguments || "{}" },
        })),
      });

      for (const tc of result.toolCalls) {
        if (!aborted) sseWrite(res, "tool", { name: tc.name, label: LABELS[tc.name] || "Working" });
        const output = await runTool(tc.name, tc.arguments, ctx);
        messages.push({ role: "tool", tool_call_id: tc.id, content: String(output).slice(0, 7000) });
        if (!aborted && ctx.sources.length) sseWrite(res, "sources", { sources: ctx.sources });
      }
      if (!aborted && ctx.actions.length) sseWrite(res, "actions", { actions: ctx.actions });
    }

    if (!finalText.trim()) {
      finalText = "I couldn't put together an answer for that. Try rephrasing, or ask it a bit more specifically.";
      if (!aborted) sseWrite(res, "token", { text: finalText });
    }

    conversation.messages.push({
      role: "assistant",
      content: finalText,
      provider: ctx.usedWeb ? "tavily" : "groq",
      sources: ctx.sources,
    });
    await conversation.save();

    if (!aborted) sseWrite(res, "done", { conversationId: conversation._id, title: conversation.title });
  } catch (err) {
    console.error("Chat stream error:", err?.status, err?.message);
    if (finalText.trim()) {
      // Keep whatever streamed before the failure so a reload doesn't lose it.
      conversation.messages.push({ role: "assistant", content: finalText, provider: "groq", sources: ctx.sources });
      await conversation.save().catch(() => {});
    }
    if (!aborted) sseWrite(res, "error", { message: friendlyError(err) });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
}

module.exports = {
  listConversations,
  createConversation,
  getConversation,
  deleteConversation,
  sendMessage,
};
