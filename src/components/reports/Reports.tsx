"use client";

import { format } from "date-fns";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { jsPDF } from "jspdf";
import { useEffect, useState } from "react";
import { MockScoreChart } from "@/components/charts/MockScoreChart";
import { StudyHoursChart } from "@/components/charts/StudyHoursChart";

type ReportData = {
  period: string;
  range: { from: string; to: string };
  summary: {
    attendancePercent: number;
    countedStudyDays: number;
    presentDays: number;
    partialDays: number;
    absentDays: number;
    studyHours: number;
    completedTargets: number;
    pendingTargets: number;
    targetCompletionPercent: number;
    revisionsCompleted: number;
    mockTests: number;
    mockAverage: number;
    syllabusCompleted: number;
    syllabusTotal: number;
    syllabusPercent: number;
    partA: { completed: number; total: number };
    partB: { completed: number; total: number };
  };
  daily: Array<{ date: string; label: string; studyHours: number; completedTargets: number; targets: number; attendance: string | null }>;
  tests: Array<{ date: string; name: string; score: number; partA: number; partB: number }>;
  sessions: Array<{ date: string; topic: string; minutes: number }>;
  revisionItems: Array<{ topic: string; completedAt: string; practiceScore: number | null }>;
};

export function Reports() {
  const [period, setPeriod] = useState("week");
  const [date, setDate] = useState(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()));
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setError("");
      try {
        const response = await fetch(`/api/reports?period=${period}&date=${date}`, { cache: "no-store" });
        const result = (await response.json()) as ReportData & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load report.");
        if (active) setData(result);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load report.");
      }
    }
    void load();
    return () => { active = false; };
  }, [period, date]);

  const downloadPdf = () => {
    if (!data) return;
    const pdf = new jsPDF();
    const { summary, range } = data;
    pdf.setFontSize(18);
    pdf.text("GSSSB Study Tracker Report", 16, 20);
    pdf.setFontSize(10);
    pdf.text(`${period.toUpperCase()} REPORT · ${range.from} to ${range.to}`, 16, 28);
    pdf.text("Technical Assistant (Class-3) · Advertisement 456/2026-27", 16, 35);
    const lines = [
      `Attendance: ${summary.attendancePercent}% (${summary.presentDays} present, ${summary.partialDays} partial, ${summary.absentDays} absent)`,
      `Study time: ${summary.studyHours} hours`,
      `Targets: ${summary.completedTargets} completed, ${summary.pendingTargets} pending (${summary.targetCompletionPercent}%)`,
      `Syllabus: ${summary.syllabusCompleted}/${summary.syllabusTotal} nodes (${summary.syllabusPercent}%)`,
      `Part A: ${summary.partA.completed}/${summary.partA.total} · Part B: ${summary.partB.completed}/${summary.partB.total}`,
      `Revisions completed: ${summary.revisionsCompleted}`,
      `Mock tests: ${summary.mockTests} · Average: ${summary.mockAverage}/210`,
    ];
    pdf.setFontSize(12);
    lines.forEach((line, index) => pdf.text(line, 16, 52 + index * 10));
    pdf.setFontSize(9);
    pdf.text("Report contains only your own saved records.", 16, 135);
    pdf.save(`gsssb-${period}-report.pdf`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><p className="eyebrow">PERSONAL PERFORMANCE</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Reports & analytics</h1><p className="mt-1 text-sm text-slate-500">All figures are calculated from your own saved study records.</p></div>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="report-period">Report period</label>
          <select id="report-period" className="form-input !min-h-10 !w-auto" value={period} onChange={(event) => setPeriod(event.target.value)}><option value="day">Daily report</option><option value="week">Weekly report</option><option value="month">Monthly report</option><option value="overall">Overall report</option></select>
          {period !== "overall" && <input aria-label="Report date" type="date" className="form-input !min-h-10 !w-auto" value={date} onChange={(event) => setDate(event.target.value)} />}
          <button disabled={!data} onClick={downloadPdf} className="button-secondary !min-h-10"><FileText size={14} /> PDF</button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {data && (
        <>
          <p className="text-xs text-slate-400">Report range: {format(new Date(`${data.range.from}T00:00:00`), "d MMM yyyy")} – {format(new Date(`${data.range.to}T00:00:00`), "d MMM yyyy")}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Attendance" value={`${data.summary.attendancePercent}%`} sub={`${data.summary.countedStudyDays} recorded days`} />
            <Metric label="Study hours" value={`${data.summary.studyHours}h`} sub="Completed sessions" />
            <Metric label="Syllabus" value={`${data.summary.syllabusPercent}%`} sub={`${data.summary.syllabusCompleted}/${data.summary.syllabusTotal} nodes`} />
            <Metric label="Mock average" value={`${data.summary.mockAverage}/210`} sub={`${data.summary.mockTests} tests in period`} />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <section className="card p-5"><h2 className="section-title">Study hours by day</h2><p className="mt-1 text-[11px] text-slate-400">From completed sessions in the selected period</p><div className="mt-3"><StudyHoursChart data={data.daily.map((day) => ({ ...day, hours: day.studyHours }))} /></div></section>
            <section className="card p-5"><h2 className="section-title">Mock test scores</h2><p className="mt-1 text-[11px] text-slate-400">Part A + Part B, out of 210</p><div className="mt-3"><MockScoreChart data={data.tests} /></div></section>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <section className="card p-5">
              <h2 className="section-title">Part-wise syllabus progress</h2>
              <Progress label="Part A · 90 marks" complete={data.summary.partA.completed} total={data.summary.partA.total} />
              <Progress label="Part B · 120 marks" complete={data.summary.partB.completed} total={data.summary.partB.total} />
              <p className="mt-4 text-[11px] text-slate-400">The overall syllabus percentage reflects all 536 topic nodes; the syllabus root and parts are structural nodes.</p>
            </section>
            <section className="card p-5">
              <div className="flex items-center justify-between"><div><h2 className="section-title">Export your records</h2><p className="mt-1 text-[11px] text-slate-400">Exports contain only your own data.</p></div><FileSpreadsheet size={16} className="text-emerald-600" /></div>
              <div className="mt-4 flex flex-wrap gap-2">
                <ExportLink type="attendance" label="Attendance CSV" />
                <ExportLink type="syllabus" label="Syllabus CSV" />
                <ExportLink type="study-hours" label="Study hours CSV" />
                <ExportLink type="mock-tests" label="Mock tests CSV" />
              </div>
              <button onClick={downloadPdf} className="button-secondary mt-3"><Download size={14} /> Download current report as PDF</button>
            </section>
          </div>
          <section className="card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4"><h2 className="section-title">Daily breakdown</h2></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-400"><tr><th className="px-5 py-3">Date</th><th className="px-4 py-3">Attendance</th><th className="px-4 py-3">Study hours</th><th className="px-4 py-3">Targets</th><th className="px-4 py-3">Revisions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{data.daily.filter((day) => day.date <= new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())).map((day) => <tr key={day.date} className="text-slate-600"><td className="px-5 py-3">{day.label}</td><td className="px-4 py-3">{day.attendance?.toLowerCase() ?? "—"}</td><td className="px-4 py-3">{day.studyHours}h</td><td className="px-4 py-3">{day.completedTargets}/{day.targets}</td><td className="px-4 py-3">{data.revisionItems.filter((revision) => revision.completedAt.slice(0, 10) === day.date).length}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return <section className="card p-4"><p className="card-title">{label}</p><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-[10px] text-slate-400">{sub}</p></section>;
}
function Progress({ label, complete, total }: { label: string; complete: number; total: number }) {
  const percent = total ? Math.round((complete / total) * 100) : 0;
  return <div className="mt-5"><div className="flex justify-between text-xs"><span className="text-slate-600">{label}</span><span className="text-slate-400">{complete}/{total} · {percent}%</span></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{ width: `${percent}%` }} /></div></div>;
}
function ExportLink({ type, label }: { type: string; label: string }) {
  return <a href={`/api/export?type=${type}`} className="button-secondary !min-h-9 text-xs"><Download size={13} />{label}</a>;
}
