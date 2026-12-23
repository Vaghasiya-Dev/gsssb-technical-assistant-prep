import {
  ArrowUpRight,
  BookOpenCheck,
  CalendarCheck2,
  Clock3,
  Flame,
  ListChecks,
  Timer,
} from "lucide-react";
import Link from "next/link";
import { StudyHoursChart } from "@/components/charts/StudyHoursChart";
import { TodayPlanCard } from "@/components/dashboard/TodayPlanCard";
import { requireUser } from "@/lib/auth";
import { appDateKey } from "@/lib/dates";
import { getDashboardMetrics } from "@/lib/metrics";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Asia/Kolkata",
});

export default async function DashboardPage() {
  const user = await requireUser();
  const metrics = await getDashboardMetrics(user.id);
  const date = new Date(`${appDateKey()}T00:00:00.000Z`);
  const firstName = user.fullName.trim().split(/\s+/)[0] ?? "there";

  const cards = [
    { title: "Syllabus covered", value: `${metrics.syllabus.percent}%`, detail: `${metrics.syllabus.completed} of ${metrics.syllabus.total} nodes`, icon: BookOpenCheck, tone: "indigo" },
    { title: "Attendance", value: `${metrics.attendance.percent}%`, detail: `${metrics.attendance.presentDays} present days`, icon: CalendarCheck2, tone: "emerald" },
    { title: "Study hours", value: `${metrics.study.totalHours}h`, detail: "Logged across sessions", icon: Clock3, tone: "amber" },
    { title: "Current streak", value: `${metrics.streak.current} days`, detail: `Longest ${metrics.streak.longest} days`, icon: Flame, tone: "rose" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-slate-400">{dateFormatter.format(date)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">
            Good day, {firstName} <span aria-hidden="true">✦</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">A steady plan beats a perfect plan. What will you study today?</p>
        </div>
        <Link href="/timer" className="button-primary self-start sm:self-auto">
          <Timer size={15} /> Start a session
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ title, value, detail, icon: Icon, tone }) => (
          <section className="card p-4 sm:p-5" key={title}>
            <div className="flex items-center justify-between">
              <span className="card-title">{title}</span>
              <span className={`rounded-xl p-2 ${tone === "indigo" ? "bg-indigo-50 text-indigo-600" : tone === "emerald" ? "bg-emerald-50 text-emerald-600" : tone === "amber" ? "bg-amber-50 text-amber-600" : "bg-rose-50 text-rose-600"}`}>
                <Icon size={16} />
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
            <p className="mt-1 text-[11px] text-slate-400">{detail}</p>
          </section>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_.9fr]">
        <div className="space-y-4">
          <TodayPlanCard plan={metrics.todayPlan} />
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="section-title">Study time this week</h2>
                <p className="mt-1 text-[11px] text-slate-400">Calculated from your completed study sessions</p>
              </div>
              <Link href="/reports" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                View reports <ArrowUpRight size={13} className="ml-1 inline" />
              </Link>
            </div>
            <div className="mt-3"><StudyHoursChart data={metrics.study.weekly} /></div>
          </section>
        </div>
        <div className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="section-title">Syllabus progress</h2>
                <p className="mt-1 text-[11px] text-slate-400">Only topics you have marked complete count</p>
              </div>
              <Link href="/syllabus" className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-indigo-600" aria-label="Open syllabus"><ArrowUpRight size={16} /></Link>
            </div>
            <ProgressRow label="Part A · 90 marks" complete={metrics.syllabus.partA.completed} total={metrics.syllabus.partA.total} percentage={metrics.syllabus.partA.percent} color="bg-violet-500" />
            <ProgressRow label="Part B · 120 marks" complete={metrics.syllabus.partB.completed} total={metrics.syllabus.partB.total} percentage={metrics.syllabus.partB.percent} color="bg-indigo-500" />
            <div className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
              {metrics.syllabus.pending} syllabus nodes still to study
            </div>
          </section>
          <section className="card p-5">
            <h2 className="section-title">Your next steps</h2>
            <div className="mt-3 space-y-1">
              <QuickLink href="/revisions" icon={Clock3} label="Revisions due" value={`${metrics.revisionsDue} due`} />
              <QuickLink href="/planner" icon={ListChecks} label="Pending targets" value={`${metrics.pendingTargets} open`} />
              <QuickLink href="/mock-tests" icon={BookOpenCheck} label="Mock tests" value={`${metrics.mockTests.count} recorded`} />
            </div>
            <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
              <p className="text-xs font-semibold text-indigo-900">Preparation deadline</p>
              <p className="mt-1 text-[11px] text-indigo-700">
                {metrics.daysRemaining} days remaining through 31 March 2027
              </p>
            </div>
          </section>
        </div>
      </div>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="section-title">Recent activity</h2>
            <p className="mt-1 text-[11px] text-slate-400">Personal activity from your study records</p>
          </div>
          <Link href="/activity" className="text-xs font-semibold text-indigo-600">View feed</Link>
        </div>
        {metrics.recentActivities.length ? (
          <div className="mt-4 divide-y divide-slate-100">
            {metrics.recentActivities.map((activity) => (
              <div key={activity.id} className="flex items-center gap-3 py-3">
                <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><BookOpenCheck size={15} /></span>
                <p className="flex-1 text-sm text-slate-700">{activity.message}</p>
                <time className="text-[11px] text-slate-400">{activity.createdAt.toLocaleDateString()}</time>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-600">Your study activity will show up here.</p>
            <p className="mt-1 text-xs text-slate-400">Complete a target, track a session, or mark a syllabus item.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function ProgressRow({
  label,
  complete,
  total,
  percentage,
  color,
}: {
  label: string;
  complete: number;
  total: number;
  percentage: number;
  color: string;
}) {
  return (
    <div className="mt-5">
      <div className="flex justify-between gap-3 text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="text-slate-400">{complete}/{total} · {percentage}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

function QuickLink({
  href,
  icon: Icon,
  label,
  value,
}: {
  href: string;
  icon: typeof Clock3;
  label: string;
  value: string;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-slate-50">
      <span className="rounded-lg bg-slate-100 p-2 text-slate-500"><Icon size={15} /></span>
      <span className="flex-1 text-xs font-medium text-slate-700">{label}</span>
      <span className="text-[11px] text-slate-400">{value}</span>
    </Link>
  );
}
