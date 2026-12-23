import { ProgressStatus, SyllabusNodeType } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { appDateKey } from "@/lib/dates";
import { db } from "@/lib/db";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function csvResponse(filename: string, rows: unknown[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const type = new URL(request.url).searchParams.get("type");
  const today = appDateKey();

  if (type === "attendance") {
    const records = await db.attendance.findMany({
      where: { userId: user.id, date: { lte: new Date(`${today}T00:00:00.000Z`) } },
      orderBy: { date: "asc" },
    });
    const rows = [["Date", "Status", "Notes"], ...records.map((record) => [
      record.date.toISOString().slice(0, 10),
      record.status,
      record.notes,
    ])];
    return csvResponse("gsssb-attendance.csv", rows);
  }

  if (type === "syllabus") {
    const nodes = await db.syllabusNode.findMany({
      where: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
      include: { progress: { where: { userId: user.id }, select: { status: true, practiceScore: true, completionPercentage: true } } },
      orderBy: [{ part: "asc" }, { order: "asc" }],
    });
    const rows = [["Part", "Item type", "Topic", "Status", "Completion percent", "Practice score"], ...nodes.map((node) => [
      node.part,
      node.type,
      node.title,
      node.progress[0]?.status ?? ProgressStatus.NOT_STARTED,
      node.progress[0]?.completionPercentage ?? 0,
      node.progress[0]?.practiceScore ?? "",
    ])];
    return csvResponse("gsssb-syllabus-progress.csv", rows);
  }

  if (type === "study-hours") {
    const sessions = await db.studySession.findMany({
      where: { userId: user.id, endedAt: { not: null } },
      include: { node: { select: { title: true } } },
      orderBy: { startedAt: "asc" },
    });
    const rows = [["Date", "Topic", "Minutes"], ...sessions.map((session) => [
      session.startedAt.toISOString(),
      session.node?.title ?? "General study",
      Math.round(session.durationSeconds / 60),
    ])];
    return csvResponse("gsssb-study-hours.csv", rows);
  }

  if (type === "mock-tests") {
    const tests = await db.mockTest.findMany({ where: { userId: user.id }, orderBy: { testDate: "asc" } });
    const rows = [["Date", "Name", "Part A", "Part B", "Total", "Correct", "Incorrect", "Unattempted"], ...tests.map((test) => [
      test.testDate.toISOString().slice(0, 10),
      test.name,
      test.partAScore,
      test.partBScore,
      test.totalScore,
      test.correctAnswers,
      test.incorrectAnswers,
      test.unattempted,
    ])];
    return csvResponse("gsssb-mock-tests.csv", rows);
  }

  return NextResponse.json({ error: "Choose attendance, syllabus, study-hours, or mock-tests export." }, { status: 400 });
}
