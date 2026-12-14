"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { listRoadmaps } from "@/lib/roadmap-api";

const shortcuts = [
  { href: "/dashboard/tutor", label: "AI Tutor", hint: "Ask anything, or about your documents" },
  { href: "/dashboard/documents", label: "Documents", hint: "Upload notes and question them" },
  { href: "/dashboard/quizzes", label: "Knowledge check", hint: "Quiz yourself on a topic" },
  { href: "/dashboard/notes", label: "Notes", hint: "Cheat sheets and flashcards" },
  { href: "/dashboard/roadmap", label: "Roadmaps", hint: "A week-by-week study plan" },
  { href: "/dashboard/planner", label: "Study planner", hint: "Today's tasks and your streak" },
  { href: "/dashboard/career", label: "Career mentor", hint: "Skill gaps for the role you want" },
];

export default function DashboardOverviewPage() {
  const user = useAuthStore((s) => s.user);
  const [activeRoadmaps, setActiveRoadmaps] = useState<number | null>(null);

  useEffect(() => {
    listRoadmaps()
      .then((r) => setActiveRoadmaps(r.filter((x) => x.status === "ready").length))
      .catch(() => setActiveRoadmaps(0));
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-4xl font-medium tracking-tight">
        {greeting}
        {user ? `, ${user.name.split(" ")[0]}` : ""}.
      </h1>

      <dl className="mt-8 grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-surface">
        {[
          { label: "Streak", value: `${user?.streak ?? 0} ${user?.streak === 1 ? "day" : "days"}` },
          { label: "XP", value: String(user?.xp ?? 0) },
          { label: "Active roadmaps", value: activeRoadmaps === null ? "–" : String(activeRoadmaps) },
        ].map((s) => (
          <div key={s.label} className="px-5 py-4">
            <dt className="font-mono text-[11px] uppercase tracking-widest text-subtle">{s.label}</dt>
            <dd className="mt-1 font-display text-3xl font-medium">{s.value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mb-3 mt-12 font-mono text-[11px] uppercase tracking-widest text-subtle">Jump in</h2>
      <ul className="divide-y divide-border border-y border-border">
        {shortcuts.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="group flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-muted/50">
              <div className="flex flex-col gap-0.5 px-1 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="w-44 font-medium">{s.label}</span>
                <span className="text-sm text-subtle">{s.hint}</span>
              </div>
              <ArrowUpRight className="mr-1 h-4 w-4 shrink-0 text-subtle transition-colors group-hover:text-accent" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
