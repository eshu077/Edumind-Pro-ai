# EduMind Pro AI

A study workspace. Upload your notes, ask questions that cite the passage they came from, then turn the same
material into quizzes, flashcards and a week-by-week plan.

Stack: Next.js 15 (App Router, TypeScript, Tailwind) · Node/Express · MongoDB Atlas · Groq.

## What's in it

- **AI Tutor**: a tool-using agent. It decides on its own when to search your documents, search the web
  (Tavily), check your progress, or add a task to your planner. Streams answers, renders Markdown, code,
  LaTeX and Mermaid diagrams, and has voice input and read-aloud (browser features, no key needed).
- **Documents**: upload PDF, DOCX, PPTX or TXT and ask questions. Answers cite numbered excerpts and are
  restricted to what the files contain.
- **Roadmaps**: subject + level + weeks in, a week-by-week plan out (milestones, projects, resources, tickable
  tasks, progress bar, certificate at 100%).
- **Knowledge check**: generated quizzes (MCQ, true/false, fill in the blank, short answer). Graded on the
  server; correct answers are never sent to the browser before you submit.
- **Notes**: notes, cheat sheets, summaries, flashcards, mind-map outlines, interview Q&A. PDF/Markdown export.
- **Study planner**: daily tasks with a streak and XP that update as you complete things.
- **Career mentor**, **Settings** (name + avatar), **Admin dashboard** (role-gated), light and dark themes.

Not included: Google login, email verification (signup logs you in straight away), code-execution playground,
resume analyzer, mock interviews, a cross-user leaderboard.

## 1. Accounts you need

| Needed for | Service | Required? |
|---|---|---|
| Database | MongoDB Atlas (free M0) | yes |
| Every AI feature | Groq API key (console.groq.com/keys, free) | yes |
| Live web search in the tutor | Tavily (app.tavily.com, free) | optional |
| Avatar upload | Cloudinary | optional |
| "Forgot password" email | any SMTP (Gmail app password) | optional |

## 2. Run locally

```bash
cd backend
cp .env.example .env     # fill MONGO_URI, JWT secrets, GROQ_API_KEY
npm install
npm run dev              # http://localhost:5000  (check /api/health)

cd ../frontend
cp .env.local.example .env.local
npm install
npm run dev              # http://localhost:3000
```

Generate the JWT secrets (run twice, one per secret):
`node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`

`.env` rules: `KEY=value`, no spaces around `=`, no quotes needed, no trailing `/` on URLs. If the backend
exits on start it prints exactly which variable is missing or why Mongo refused the connection.

MongoDB Atlas: Database Access → create a user; Network Access → add `0.0.0.0/0`; Connect → Drivers → copy the
string into `MONGO_URI`, replace `<password>`, and put a database name before the `?` (e.g. `/edumind?`).
Special characters in the password must be URL-encoded (`@` → `%40`).

## 3. Deploy

**Backend → Render** (Web Service, root directory `backend`, build `npm install`, start `npm start`)

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGO_URI` | Atlas string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | two random strings |
| `CLIENT_URL` | your Vercel URL, **no trailing slash** (several allowed, comma-separated) |
| `GROQ_API_KEY` | your key |
| `TAVILY_API_KEY`, `CLOUDINARY_*`, `SMTP_*` | optional |

**Frontend → Vercel** (root directory `frontend`)

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | your Render URL, **no trailing slash** |

Deploy order: Render first, then Vercel with the Render URL, then put the Vercel URL into `CLIENT_URL` on Render
and let it redeploy. Changing `NEXT_PUBLIC_API_URL` needs a Vercel redeploy (it's baked in at build time).

Login/signup/refresh requests go through a Next.js rewrite (`/api/auth/*` → Render), so the refresh cookie is
first-party and keeps working in Safari/Brave and with third-party-cookie blocking. Everything else calls Render
directly with a bearer token.

Render's free tier sleeps when idle; the first request can take up to a minute. The login screen says so while
it waits.

**Make yourself admin**: sign up, then in Atlas open the `users` collection, set your document's `role` to
`"admin"`, log out and back in.

## 4. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `uri parameter ... got "undefined"` | `MONGO_URI` missing or misnamed in `backend/.env` |
| `Failed to fetch` / CORS error | `CLIENT_URL` on Render doesn't match the Vercel URL, or Render is still waking up |
| "rate limit was hit" in the tutor | Groq free tier limits; wait a minute (the app already falls back to other models) |
| AI features fail with "key missing or invalid" | `GROQ_API_KEY` not set on the server |
| Tutor never searches the web | `TAVILY_API_KEY` not set |
| Hydration warning mentioning `fdprocessedid` | a browser extension; harmless, try incognito |

## 5. How the AI part works

- **One gateway** (`backend/src/ai/llm.js`): every call picks from `openai/gpt-oss-120b`, `openai/gpt-oss-20b`,
  `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, checked against what your key can actually use (set `GROQ_MODEL`
  to force one). A model that returns 429 or is retired is skipped automatically for a minute.
- **Tutor agent** (`chatController.js`, `ai/tools.js`): streams a response, and if the model calls a tool
  (`search_web`, `search_documents`, `add_study_task`, `get_my_progress`) the server runs it, feeds the result back,
  and continues, up to four steps. Citations `[n]` map to the sources shown under the answer.
- **Document search**: BM25 keyword ranking by default. It's instant and light enough for a 512 MB free host.
  For semantic search: `npm i @xenova/transformers` in `backend` and set `USE_LOCAL_EMBEDDINGS=true`
  (re-upload documents afterwards).
- **Structured generation** (roadmaps, quizzes, notes, career plans): JSON mode, tolerant parsing, and one automatic
  retry if the model returns malformed JSON.
- Groq's free tier has per-minute token limits; long documents or very long roadmaps can hit them. Answers are
  kept compact on purpose.

## 6. Layout

```
backend/src   config/ ai/ controllers/ middleware/ models/ routes/ utils/
frontend      app/(auth)  app/dashboard/*  components/  lib/
```
