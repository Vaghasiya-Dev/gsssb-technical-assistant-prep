"use client";

import {
  Activity,
  Award,
  Bell,
  BookOpenCheck,
  CalendarCheck2,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Timer,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useState } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const groups = [
  {
    label: "WORKSPACE",
    items: [
      { href: "/dashboard", title: "Overview", icon: LayoutDashboard },
      { href: "/planner", title: "Daily planner", icon: CalendarDays },
      { href: "/attendance", title: "Attendance", icon: CalendarCheck2 },
      { href: "/syllabus", title: "Syllabus tracker", icon: BookOpenCheck },
      { href: "/timer", title: "Study timer", icon: Timer },
      { href: "/revisions", title: "Revision queue", icon: Clock3 },
      { href: "/mock-tests", title: "Mock tests", icon: ClipboardList },
      { href: "/reports", title: "Reports & analytics", icon: ChartNoAxesCombined },
    ],
  },
  {
    label: "STUDY COMMUNITY",
    items: [
      { href: "/friends", title: "My friends", icon: UsersRound },
      { href: "/find-students", title: "Find students", icon: Search },
      { href: "/leaderboard", title: "Leaderboard", icon: Award },
      { href: "/challenges", title: "Challenges", icon: Sparkles },
      { href: "/activity", title: "Activity feed", icon: Activity },
      { href: "/notifications", title: "Notifications", icon: Bell },
    ],
  },
  {
    label: "ACCOUNT",
    items: [
      { href: "/profile", title: "My profile", icon: UserRound },
      { href: "/settings", title: "Settings & privacy", icon: Settings },
    ],
  },
];

export function WorkspaceShell({
  fullName,
  username,
  children,
}: {
  fullName: string;
  username: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign out failed.");
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="workspace-page min-h-screen">
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-slate-950/30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className="app-sidebar fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col overflow-y-auto bg-[#111827] px-4 pb-4 pt-5 text-white md:translate-x-0" data-open={sidebarOpen}>
        <div className="flex items-center justify-between px-1 pb-7">
          <Link href="/dashboard" className="flex items-center gap-3">
            <span className="brand-mark !h-9 !w-9 !rounded-xl !text-base">G</span>
            <span className="text-[13px] font-bold leading-tight tracking-tight">
              GSSSB <span className="block font-medium text-slate-400">Study Tracker</span>
            </span>
          </Link>
          <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 md:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <div className="mb-5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
          <p className="text-[10px] font-semibold tracking-wider text-slate-500">PREPARING FOR</p>
          <p className="mt-1 text-xs font-semibold text-slate-200">Technical Assistant</p>
          <p className="mt-0.5 text-[10px] text-slate-500">Class-3 · Adv. 456/2026-27</p>
        </div>
        <nav className="flex-1 space-y-6">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-2 text-[9px] font-bold tracking-[0.16em] text-slate-500">{group.label}</p>
              <div className="space-y-1">
                {group.items.map(({ href, title, icon: Icon }) => {
                  const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setSidebarOpen(false)}
                      className={`nav-link ${active ? "nav-link-active" : ""}`}
                    >
                      <Icon size={16} strokeWidth={1.8} />
                      <span>{title}</span>
                      {title === "Notifications" && (
                        <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-300" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-5 rounded-xl bg-gradient-to-br from-indigo-500/20 to-violet-500/10 p-3">
          <div className="flex items-center gap-2 text-indigo-300"><ShieldCheck size={14} /><span className="text-[10px] font-bold">PRIVATE BY DEFAULT</span></div>
          <p className="mt-1.5 text-[10px] leading-4 text-slate-400">You control what you share with friends.</p>
        </div>
      </aside>

      <div className="min-h-screen md:pl-[248px]">
        <header className="workspace-header sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-slate-200/80 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <button className="rounded-lg border border-slate-200 p-2 text-slate-600 md:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
              <Menu size={18} />
            </button>
            <div>
              <p className="text-xs font-semibold text-slate-900">{getPageTitle(pathname)}</p>
              <p className="hidden text-[10px] text-slate-400 sm:block">Small consistent steps add up.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Link href="/notifications" className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Notifications">
              <Bell size={17} />
            </Link>
            <Link href="/profile" className="flex items-center gap-2 rounded-xl p-1.5 pr-2 hover:bg-slate-50">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                {fullName.trim().slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-[130px] truncate text-xs font-semibold text-slate-800">{fullName}</span>
                <span className="block text-[10px] text-slate-400">@{username}</span>
              </span>
              <ChevronDown size={13} className="hidden text-slate-400 sm:block" />
            </Link>
            <button
              onClick={signOut}
              disabled={signingOut}
              className="rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

function getPageTitle(pathname: string): string {
  const route = pathname.split("/")[1] ?? "dashboard";
  for (const group of groups) {
    const item = group.items.find((entry) => entry.href === `/${route}`);
    if (item) return item.title;
  }
  return "Study workspace";
}
