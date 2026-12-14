import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

const tools = [
  {
    name: "AI Tutor",
    body: "Chat that remembers the conversation, searches the web for anything recent, and checks your uploaded documents first when you mention your notes. It can also add tasks to your planner.",
  },
  {
    name: "Documents",
    body: "Upload PDF, Word, PowerPoint or text files. Ask questions and get answers that cite the exact excerpt, or a plain \u201cthat isn\u2019t in your files\u201d.",
  },
  {
    name: "Roadmaps",
    body: "Pick a subject, a level and a number of weeks. You get a week-by-week plan with milestones, projects and resources, plus tasks you can tick off.",
  },
  {
    name: "Knowledge check",
    body: "Quizzes on any topic: multiple choice, true/false, fill in the blank. Graded on the server, with an explanation for every question.",
  },
  {
    name: "Notes",
    body: "Notes, cheat sheets, summaries, flashcards and interview questions from a topic or from one of your documents. Export to PDF or Markdown.",
  },
  {
    name: "Study planner",
    body: "A day-by-day task list with a streak and XP counter that update as you finish things.",
  },
  {
    name: "Career mentor",
    body: "Name the role you want. Get the skill gaps, an ordered plan, and where to learn each skill.",
  },
];

const steps = [
  { title: "Add your material", body: "Upload a PDF or slides, or just name a topic." },
  { title: "Ask, quiz, plan", body: "Ask the tutor, generate a quiz, or turn it into a weekly plan." },
  { title: "Tick things off", body: "Finish tasks, keep the streak, download a certificate at the end." },
];

export default function LandingPage() {
  return (
    <main>
      <header className="border-b border-border">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/" className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold tracking-tight">EduMind</span>
            <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-accent">pro</span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-3">
            <a href="#inside" className="hidden px-2 text-sm text-subtle hover:text-foreground sm:block">What&apos;s inside</a>
            <a href="#how" className="hidden px-2 text-sm text-subtle hover:text-foreground sm:block">How it works</a>
            <ThemeToggle />
            <Link href="/login" className="px-2 text-sm text-foreground hover:text-accent">Log in</Link>
            <Button size="sm" asChild>
              <Link href="/signup">Start free</Link>
            </Button>
          </nav>
        </div>
      </header>

      <section className="container grid gap-12 py-16 md:py-24 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-subtle">A study workspace</p>
          <h1 className="mt-4 font-display text-5xl font-medium leading-[1.04] tracking-tight md:text-6xl">
            Your notes, but they answer back.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-subtle">
            Upload your PDFs and slides, ask the tutor anything, and get answers that point to the passage they came from.
            The same material turns into quizzes, flashcards and a week-by-week plan.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button size="lg" asChild>
              <Link href="/signup">Create a free account</Link>
            </Button>
            <a href="#inside" className="text-sm text-foreground underline underline-offset-4 hover:text-accent">
              See what&apos;s inside
            </a>
          </div>
          <p className="mt-4 font-mono text-xs text-subtle">Free to use. Sign up takes about twenty seconds.</p>
        </div>

        {/* A static example of the product, built from the same markup the app uses. */}
        <div className="rounded-xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="font-mono text-xs text-subtle">AI Tutor</span>
            <span className="font-mono text-xs text-subtle">example</span>
          </div>
          <div className="space-y-5 p-5 text-sm">
            <div className="ml-auto w-fit max-w-[85%] rounded-lg bg-muted px-3.5 py-2.5">
              How is round robin different from priority scheduling? Use my OS notes.
            </div>
            <p className="font-mono text-xs text-subtle">&gt; searched OS_Notes.pdf</p>
            <div className="space-y-3 leading-relaxed">
              <p>
                <strong className="font-semibold">Round robin</strong> gives every process the same time slice and rotates
                through them, so nobody waits long <span className="font-mono text-xs text-accent">[1]</span>.
              </p>
              <p>
                <strong className="font-semibold">Priority scheduling</strong> always runs the highest-priority process first.
                Low-priority ones can starve unless you add aging <span className="font-mono text-xs text-accent">[2]</span>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <span className="rounded-md border border-border px-2 py-1 font-mono text-[11px] text-subtle">[1] OS_Notes.pdf · excerpt 4</span>
              <span className="rounded-md border border-border px-2 py-1 font-mono text-[11px] text-subtle">[2] OS_Notes.pdf · excerpt 5</span>
            </div>
          </div>
        </div>
      </section>

      <section id="inside" className="border-t border-border">
        <div className="container py-16 md:py-20">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-3xl font-medium tracking-tight md:text-4xl">What&apos;s inside</h2>
            <span className="font-mono text-xs text-subtle">{String(tools.length).padStart(2, "0")} tools, one account</span>
          </div>
          <ul className="mt-10 divide-y divide-border border-y border-border">
            {tools.map((t, i) => (
              <li key={t.name} className="grid gap-2 py-5 md:grid-cols-[4rem_14rem_1fr] md:gap-6">
                <span className="font-mono text-xs text-subtle md:pt-1">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="font-medium">{t.name}</h3>
                <p className="max-w-2xl leading-relaxed text-subtle">{t.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="how" className="border-t border-border bg-muted/50">
        <div className="container py-16 md:py-20">
          <h2 className="font-display text-3xl font-medium tracking-tight md:text-4xl">How a session goes</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title}>
                <span className="font-mono text-xs text-accent">Step {i + 1}</span>
                <h3 className="mt-2 font-medium">{s.title}</h3>
                <p className="mt-1 leading-relaxed text-subtle">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12">
            <Button size="lg" asChild>
              <Link href="/signup">Start with one document</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="container flex flex-col gap-6 py-8 text-sm md:flex-row md:items-center md:justify-between">
          <div>
            <p>
              Built by <span className="font-medium">Eshu Sharma</span>
              <span className="text-subtle"> · B.Tech CSE (AI &amp; ML)</span>
            </p>
            <a href="mailto:eshu6399921101@gmail.com" className="font-mono text-xs text-accent underline-offset-4 hover:underline">
              eshu6399921101@gmail.com
            </a>
          </div>
          <div className="flex items-center gap-6 text-subtle">
            <span className="font-mono text-xs">© {new Date().getFullYear()} EduMind Pro AI</span>
            <Link href="/login" className="hover:text-foreground">Log in</Link>
            <Link href="/signup" className="hover:text-foreground">Sign up</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
