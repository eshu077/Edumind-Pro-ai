"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BrainCircuit,
  FileText,
  Compass,
  BookOpenText,
  NotebookPen,
  CalendarClock,
  Briefcase,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { useHydrateAuth } from "@/lib/use-hydrate-auth";
import { apiFetch } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const groups = [
  {
    label: null,
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }],
  },
  {
    label: "Learn",
    items: [
      { href: "/dashboard/tutor", label: "AI Tutor", icon: BrainCircuit },
      { href: "/dashboard/documents", label: "Documents", icon: FileText },
      { href: "/dashboard/notes", label: "Notes", icon: NotebookPen },
      { href: "/dashboard/quizzes", label: "Knowledge check", icon: BookOpenText },
    ],
  },
  {
    label: "Plan",
    items: [
      { href: "/dashboard/roadmap", label: "Roadmaps", icon: Compass },
      { href: "/dashboard/planner", label: "Study planner", icon: CalendarClock },
      { href: "/dashboard/career", label: "Career mentor", icon: Briefcase },
    ],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  useHydrateAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { user, isHydrating, clearSession } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!isHydrating && !user) router.replace("/login");
  }, [isHydrating, user, router]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST", skipAuth: true });
    } catch {
      // cookie clears on its own expiry; the local session is what matters here
    } finally {
      clearSession();
      router.push("/login");
    }
  }

  if (isHydrating) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="font-mono text-xs text-subtle">Loading your workspace…</p>
      </main>
    );
  }
  if (!user) return null;

  function isActive(href: string) {
    return href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
  }

  const nav = (
    <>
      <Link href="/dashboard" className="mb-8 flex items-baseline gap-1.5 px-2">
        <span className="font-display text-2xl font-semibold tracking-tight">EduMind</span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-accent">pro</span>
      </Link>

      <nav className="flex-1 space-y-6 overflow-y-auto">
        {groups.map((group, gi) => (
          <div key={gi}>
            {group.label ? (
              <p className="mb-1.5 px-2 font-mono text-[10px] uppercase tracking-widest text-subtle">{group.label}</p>
            ) : null}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                    isActive(item.href)
                      ? "bg-muted font-medium text-foreground"
                      : "text-subtle hover:bg-muted/60 hover:text-foreground"
                  )}
                >
                  <item.icon className={cn("h-4 w-4", isActive(item.href) && "text-accent")} />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
        <div className="space-y-0.5 border-t border-border pt-4">
          {[
            { href: "/dashboard/settings", label: "Settings", icon: Settings },
            ...(user.role === "admin" ? [{ href: "/dashboard/admin", label: "Admin", icon: ShieldCheck }] : []),
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                isActive(item.href) ? "bg-muted font-medium text-foreground" : "text-subtle hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <item.icon className={cn("h-4 w-4", isActive(item.href) && "text-accent")} />
              {item.label}
            </Link>
          ))}
        </div>
      </nav>

      <div className="mt-6 border-t border-border pt-4">
        <div className="flex items-center gap-2.5 px-1">
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet text-xs font-medium text-violet-foreground">
            {user.avatar ? <Image src={user.avatar} alt={user.name} fill sizes="32px" className="object-cover" /> : user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-sm font-medium">
              {user.name}
              {user.role === "admin" && (
                <span className="rounded bg-accent/15 px-1 py-px font-mono text-[9px] uppercase tracking-wide text-accent">admin</span>
              )}
            </p>
            <p className="truncate text-xs text-subtle">{user.email}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1">
          <ThemeToggle />
          <button
            onClick={handleLogout}
            className="flex h-9 flex-1 items-center gap-2 rounded-lg px-2 text-sm text-subtle transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">{nav}</aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-surface p-4">{nav}</aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 md:hidden">
          <span className="font-display text-xl font-semibold">EduMind</span>
          <button onClick={() => setMenuOpen((v) => !v)} aria-label="Menu" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted">
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        <main className="p-6 md:p-10">{children}</main>
      </div>
    </div>
  );
}
