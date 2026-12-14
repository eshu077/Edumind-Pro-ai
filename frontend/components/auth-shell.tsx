import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="hidden flex-col justify-between border-r border-border bg-muted/60 p-10 lg:flex">
        <Link href="/" className="flex items-baseline gap-1.5">
          <span className="font-display text-2xl font-semibold tracking-tight">EduMind</span>
          <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-accent">pro</span>
        </Link>
        <div>
          <p className="font-display text-4xl font-medium leading-tight tracking-tight">
            Pick up the<br />syllabus where<br />you left it.
          </p>
          <ul className="mt-8 space-y-2 font-mono text-xs text-subtle">
            <li>→ ask questions about your own PDFs</li>
            <li>→ quizzes, flashcards, weekly plans</li>
            <li>→ streaks and certificates</li>
          </ul>
        </div>
        <p className="font-mono text-xs text-subtle">Built by Eshu Sharma</p>
      </aside>

      <div className="flex flex-col">
        <div className="flex items-center justify-between p-4 lg:justify-end">
          <Link href="/" className="font-display text-xl font-semibold lg:hidden">EduMind</Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">
            <h1 className="font-display text-3xl font-medium tracking-tight">{title}</h1>
            {subtitle ? <p className="mt-2 text-sm text-subtle">{subtitle}</p> : null}
            <div className="mt-8">{children}</div>
            {footer ? <div className="mt-8 text-sm text-subtle">{footer}</div> : null}
          </div>
        </div>
      </div>
    </main>
  );
}
