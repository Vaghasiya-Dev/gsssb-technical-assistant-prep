import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const highlights = [
  {
    icon: CalendarDays,
    title: "A plan for every day",
    description: "Follow the supplied 98-day roadmap and keep missed targets visible.",
  },
  {
    icon: BookOpenCheck,
    title: "The complete syllabus",
    description: "Track every main topic, subtopic, and nested syllabus detail.",
  },
  {
    icon: BarChart3,
    title: "Progress you can trust",
    description: "Attendance, study time, revisions, and test results come from your records.",
  },
  {
    icon: UsersRound,
    title: "Prepare together",
    description: "Share progress with friends only when your privacy settings allow it.",
  },
];

export default async function HomePage() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="landing-page min-h-screen overflow-hidden">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-3">
          <span className="brand-mark">G</span>
          <span className="text-sm font-bold tracking-tight text-slate-900">
            GSSSB <span className="text-indigo-600">Study Tracker</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="button-secondary border-transparent bg-transparent">
            Sign in
          </Link>
          <Link href="/register" className="button-primary">
            Get started <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:pb-28 lg:pt-20">
        <div className="absolute -left-48 top-10 h-96 w-96 rounded-full bg-indigo-100/70 blur-3xl" />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Built around Advertisement 456/2026-27
          </div>
          <h1 className="mt-7 max-w-2xl text-4xl font-semibold leading-[1.12] tracking-[-0.045em] text-slate-950 sm:text-5xl lg:text-6xl">
            Your GSSSB preparation,{" "}
            <span className="text-indigo-600">one focused day at a time.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-600">
            Plan your study, track every part of the syllabus, build consistent
            habits, and review real progress—on your own or with trusted friends.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="button-primary min-h-12 px-5">
              Create your free account <ArrowUpRight size={16} />
            </Link>
            <Link href="/login" className="button-secondary min-h-12 px-5">
              I already have an account
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-emerald-600" /> Private by default</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-indigo-600" /> Full syllabus tracking</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={14} className="text-indigo-600" /> 98-day roadmap</span>
          </div>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-xl">
          <div className="absolute -right-4 -top-5 h-24 w-24 rounded-3xl bg-emerald-100/80 blur-2xl" />
          <div className="card relative overflow-hidden p-5 sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-5">
              <div>
                <p className="text-xs font-medium text-slate-400">YOUR STUDY SPACE</p>
                <h2 className="mt-1 text-lg font-bold text-slate-900">A clear view of today</h2>
              </div>
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <CalendarDays size={19} />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {[
                ["Syllabus covered", "From your records"],
                ["Study streak", "Built day by day"],
                ["Revisions due", "Spaced and scheduled"],
                ["Study sessions", "Time you actually log"],
              ].map(([label, caption], index) => (
                <div key={label} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
                  <div className={`mb-4 h-2 w-10 rounded-full ${index % 2 ? "bg-emerald-200" : "bg-indigo-200"}`} />
                  <p className="text-sm font-semibold text-slate-800">{label}</p>
                  <p className="mt-1 text-xs text-slate-500">{caption}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl bg-slate-950 p-5 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-400">TODAY&apos;S PLAN</p>
                  <p className="mt-1 text-sm font-semibold">Start with one achievable target</p>
                </div>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">Personal</span>
              </div>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-0 rounded-full bg-indigo-400" />
              </div>
              <p className="mt-2 text-right text-xs text-slate-400">Progress is shown after you log activity</p>
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              Preview illustration only — actual statistics appear after you sign in and add study records.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200/80 bg-white/70">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          {highlights.map(({ icon: Icon, title, description }) => (
            <div key={title} className="rounded-2xl px-3 py-2">
              <span className="inline-flex rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <Icon size={19} />
              </span>
              <h3 className="mt-4 text-sm font-bold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-7 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <span>GSSSB Study Tracker · Technical Assistant (Class-3)</span>
        <span>Built for steady preparation and personal accountability.</span>
      </footer>
    </main>
  );
}
