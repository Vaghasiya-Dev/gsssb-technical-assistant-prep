"use client";

import { format } from "date-fns";
import { ClipboardCheck, Plus, TrendingUp } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

type Test = {
  id: string;
  name: string;
  testDate: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unattempted: number;
  partAScore: number;
  partBScore: number;
  totalScore: number;
  timeTakenMinutes: number | null;
  weakTopics: string[];
  notes: string | null;
};
type TestData = { tests: Test[]; average: number; best: number };

export function MockTests() {
  const [data, setData] = useState<TestData>({ tests: [], average: 0, best: 0 });
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = async () => {
    const response = await fetch("/api/mock-tests", { cache: "no-store" });
    const result = (await response.json()) as TestData & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not load mock tests.");
    setData(result);
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load mock tests."));
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const weakTopics = String(form.get("weakTopics") ?? "").split(",").map((topic) => topic.trim()).filter(Boolean);
    const payload = {
      name: String(form.get("name") ?? ""),
      testDate: String(form.get("testDate") ?? ""),
      testType: String(form.get("testType") ?? "FULL"),
      totalQuestions: Number(form.get("totalQuestions")),
      correctAnswers: Number(form.get("correctAnswers")),
      incorrectAnswers: Number(form.get("incorrectAnswers")),
      unattempted: Number(form.get("unattempted")),
      partAScore: Number(form.get("partAScore")),
      partBScore: Number(form.get("partBScore")),
      timeTakenMinutes: form.get("timeTakenMinutes") ? Number(form.get("timeTakenMinutes")) : undefined,
      weakTopics,
      notes: String(form.get("notes") ?? ""),
    };
    try {
      const response = await fetch("/api/mock-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save mock test.");
      setShowForm(false);
      event.currentTarget.reset();
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save mock test.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">MEASURE, LEARN, IMPROVE</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Mock tests</h1>
          <p className="mt-1 text-sm text-slate-500">Record your own results. No negative-marking rule or exam duration is assumed.</p>
        </div>
        <button onClick={() => setShowForm((value) => !value)} className="button-primary self-start"><Plus size={15} /> Record a test</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <ScoreCard label="Tests recorded" value={String(data.tests.length)} />
        <ScoreCard label="Average score" value={`${data.average}/210`} />
        <ScoreCard label="Best score" value={`${data.best}/210`} />
      </div>
      {showForm && (
        <section className="card p-5">
          <h2 className="section-title">New mock test result</h2>
          <form className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={submit}>
            <TextField name="name" label="Test name" placeholder="Full syllabus mock 1" required />
            <TextField name="testDate" label="Test date" type="date" required />
            <label className="block"><span className="form-label">Test type</span><select name="testType" className="form-input"><option value="FULL">Full syllabus</option><option value="PART_A">Part A</option><option value="PART_B">Part B</option><option value="SECTIONAL">Sectional</option></select></label>
            <TextField name="totalQuestions" label="Total questions" type="number" defaultValue="210" min="1" max="210" required />
            <TextField name="correctAnswers" label="Correct answers" type="number" min="0" max="210" required />
            <TextField name="incorrectAnswers" label="Incorrect answers" type="number" min="0" max="210" required />
            <TextField name="unattempted" label="Unattempted" type="number" min="0" max="210" required />
            <TextField name="partAScore" label="Part A score / 90" type="number" min="0" max="90" step="0.5" required />
            <TextField name="partBScore" label="Part B score / 120" type="number" min="0" max="120" step="0.5" required />
            <TextField name="timeTakenMinutes" label="Time taken (minutes)" type="number" min="1" max="1440" />
            <TextField name="weakTopics" label="Weak topics (comma separated)" placeholder="Topics to revisit" />
            <label className="block sm:col-span-2"><span className="form-label">Private notes</span><textarea name="notes" maxLength={5000} className="form-input min-h-20 resize-y" placeholder="What went well? What needs work?" /></label>
            <div className="flex gap-2 sm:col-span-2"><button disabled={busy} className="button-primary" type="submit"><ClipboardCheck size={15} /> Save result</button><button type="button" className="button-secondary" onClick={() => setShowForm(false)}>Cancel</button></div>
          </form>
        </section>
      )}
      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="section-title">Test history</h2><p className="mt-1 text-[11px] text-slate-400">Scores are calculated as Part A + Part B, out of 210.</p></div>
        {data.tests.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="px-5 py-3">Test</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Part A</th><th className="px-4 py-3">Part B</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Accuracy</th><th className="px-5 py-3">Weak topics</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.tests.map((test) => {
                  const attempted = test.correctAnswers + test.incorrectAnswers;
                  return <tr key={test.id} className="text-slate-600"><td className="px-5 py-3.5 font-semibold text-slate-800">{test.name}</td><td className="px-4 py-3.5">{format(new Date(test.testDate), "d MMM yyyy")}</td><td className="px-4 py-3.5">{test.partAScore}/90</td><td className="px-4 py-3.5">{test.partBScore}/120</td><td className="px-4 py-3.5 font-bold text-indigo-700">{test.totalScore}/210</td><td className="px-4 py-3.5">{attempted ? `${Math.round((test.correctAnswers / attempted) * 100)}%` : "—"}</td><td className="max-w-52 px-5 py-3.5">{Array.isArray(test.weakTopics) ? test.weakTopics.join(", ") : "—"}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="px-5 py-12 text-center"><TrendingUp size={22} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">No mock results yet</p><p className="mt-1 text-xs text-slate-400">Record a real test result to start tracking improvement.</p></div>}
      </section>
    </div>
  );
}

function ScoreCard({ label, value }: { label: string; value: string }) {
  return <section className="card p-4"><p className="card-title">{label}</p><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p></section>;
}

function TextField({
  name,
  label,
  type = "text",
  placeholder,
  defaultValue,
  min,
  max,
  step,
  required,
}: {
  name: string;
  label: string;
  type?: string;
  placeholder?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  step?: string;
  required?: boolean;
}) {
  return <label className="block"><span className="form-label">{label}</span><input className="form-input" name={name} type={type} placeholder={placeholder} defaultValue={defaultValue} min={min} max={max} step={step} required={required} /></label>;
}
