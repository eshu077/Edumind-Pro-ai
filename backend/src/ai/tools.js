// Tools the tutor agent can call. Each tool returns a plain string for the model;
// anything the user should see as a citation is pushed onto ctx.sources.
const Document = require("../models/Document");
const Roadmap = require("../models/Roadmap");
const StudyTask = require("../models/StudyTask");
const { tavilySearch } = require("../utils/tavily");
const { searchDocuments } = require("../utils/retrieval");

const TIMEZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";

function todayInTz() {
  // en-CA formats as YYYY-MM-DD
  return new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

const LABELS = {
  search_web: "Searching the web",
  search_documents: "Reading your documents",
  add_study_task: "Adding to your planner",
  get_my_progress: "Checking your progress",
};

function buildTools({ hasDocs, hasWeb }) {
  const tools = [];

  if (hasWeb) {
    tools.push({
      type: "function",
      function: {
        name: "search_web",
        description:
          "Search the live web. Use for anything recent or that changes: news, latest versions/releases, prices, current events, research papers, or facts you are not sure about.",
        parameters: {
          type: "object",
          properties: { query: { type: "string", description: "A focused search query, 3-10 words." } },
          required: ["query"],
        },
      },
    });
  }

  if (hasDocs) {
    tools.push({
      type: "function",
      function: {
        name: "search_documents",
        description:
          "Search the user's uploaded study documents (notes, PDFs, slides). Use when the user mentions their notes/document/file/PDF or when their documents likely contain the answer.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Keywords describing the passage to find." },
            document_name: { type: "string", description: "Optional: limit the search to one document by (part of) its file name." },
          },
          required: ["query"],
        },
      },
    });
  }

  tools.push({
    type: "function",
    function: {
      name: "add_study_task",
      description: "Add a task to the user's Study Planner. Only call when the user explicitly asks to schedule, add, or be reminded of something.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short task title, e.g. 'Revise OS scheduling'." },
          date: { type: "string", description: "Date in YYYY-MM-DD." },
        },
        required: ["title", "date"],
      },
    },
  });

  tools.push({
    type: "function",
    function: {
      name: "get_my_progress",
      description: "Get the user's streak, XP, active roadmaps with progress, and upcoming planner tasks. Use when they ask how they're doing or what to study next.",
      parameters: { type: "object", properties: {} },
    },
  });

  return tools;
}

function addSource(ctx, source) {
  ctx.sources.push(source);
  return ctx.sources.length; // 1-based citation number
}

async function runTool(name, rawArgs, ctx) {
  let args = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return "Error: the tool arguments were not valid JSON. Try again with valid arguments.";
  }

  try {
    if (name === "search_web") {
      const query = String(args.query || "").trim();
      if (!query) return "Error: query is required.";
      ctx.usedWeb = true;
      const results = await tavilySearch(query, 5);
      if (results.length === 0) return "No web results found.";
      return results
        .map((r) => {
          const n = addSource(ctx, { title: r.title || r.url, url: r.url });
          return `[${n}] ${r.title}\n${String(r.content || "").slice(0, 700)}\nURL: ${r.url}`;
        })
        .join("\n\n");
    }

    if (name === "search_documents") {
      const query = String(args.query || "").trim();
      if (!query) return "Error: query is required.";
      let docs = await Document.find({ user: ctx.user._id, status: "ready" }).select("originalName chunks.text chunks.chunkIndex chunks.embedding").lean();
      if (args.document_name) {
        const needle = String(args.document_name).toLowerCase();
        const filtered = docs.filter((d) => d.originalName.toLowerCase().includes(needle));
        if (filtered.length > 0) docs = filtered;
      }
      const hits = await searchDocuments(docs, query, 5);
      if (hits.length === 0) return "No relevant passages found in the user's documents for that query.";
      return hits
        .map((h) => {
          const n = addSource(ctx, { title: `${h.documentName} · excerpt ${h.chunkIndex + 1}` });
          return `[${n}] (from "${h.documentName}")\n${h.text}`;
        })
        .join("\n\n");
    }

    if (name === "add_study_task") {
      const title = String(args.title || "").trim().slice(0, 120);
      const date = String(args.date || "").trim();
      if (!title) return "Error: title is required.";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime())) {
        return "Error: date must be a valid YYYY-MM-DD date.";
      }
      await StudyTask.create({ user: ctx.user._id, title, date });
      ctx.actions.push({ type: "task_added", title, date });
      return `Added "${title}" to the Study Planner on ${date}.`;
    }

    if (name === "get_my_progress") {
      const [roadmaps, tasks] = await Promise.all([
        Roadmap.find({ user: ctx.user._id, status: "ready" }).sort("-createdAt").limit(5),
        StudyTask.find({ user: ctx.user._id, completed: false, date: { $gte: todayInTz() } }).sort("date").limit(10),
      ]);
      const lines = [
        `Streak: ${ctx.user.streak || 0} days. XP: ${ctx.user.xp || 0}.`,
        roadmaps.length
          ? "Roadmaps:\n" + roadmaps.map((r) => `- ${r.title || r.subject}: ${r.progressPercent}% done`).join("\n")
          : "No roadmaps yet.",
        tasks.length ? "Upcoming tasks:\n" + tasks.map((t) => `- ${t.date}: ${t.title}`).join("\n") : "No upcoming planner tasks.",
      ];
      return lines.join("\n");
    }

    return `Error: unknown tool "${name}".`;
  } catch (err) {
    console.error(`[tool:${name}]`, err.message);
    return `Error: the ${name} tool failed (${err.message}). Continue without it and tell the user if it matters.`;
  }
}

module.exports = { buildTools, runTool, LABELS, todayInTz, TIMEZONE };
