import { AttendanceStatus, ProgressStatus, SyllabusNodeType, TargetStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

type Period = "day" | "week" | "month" | "overall";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const url = new URL(request.url);
  const period = (url.searchParams.get("period") ?? "week") as Period;
  const selectedDate = url.searchParams.get("date") ?? appDateKey();
  if (!["day", "week", "month", "overall"].includes(period) || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
    return NextResponse.json({ error: "Invalid report period or date." }, { status: 400 });
  }
  const todayKey = appDateKey();
  const selected = dateFromKey(selectedDate);
  let start = selected;
  let end = addDateDays(selected, 1);
  if (period === "week") {
    start = addDateDays(selected, -((selected.getUTCDay() + 6) % 7));
    end = addDateDays(start, 7);
  } else if (period === "month") {
    start = new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth(), 1));
    end = new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth() + 1, 1));
  } else if (period === "overall") {
    start = dateFromKey("1970-01-01");
    end = addDateDays(dateFromKey(todayKey), 1);
  }
  if (end > addDateDays(dateFromKey(todayKey), 1)) end = addDateDays(dateFromKey(todayKey), 1);
  const [attendance, plans, customTargets, sessions, revisions, tests, totalNodes, completedNodes, periodCompletedCount, partNodes] =
    await Promise.all([
      db.attendance.findMany({
        where: { userId: user.id, date: { gte: start, lt: end } },
        orderBy: { date: "asc" },
      }),
      db.userDailyPlan.findMany({
        where: { userId: user.id, dayDate: { gte: start, lt: end } },
        orderBy: { dayDate: "asc" },
      }),
      db.userCustomTarget.findMany({
        where: { userId: user.id, scheduledDate: { gte: start, lt: end } },
        orderBy: { scheduledDate: "asc" },
      }),
      db.studySession.findMany({
        where: { userId: user.id, startedAt: { gte: start, lt: end }, endedAt: { not: null } },
        include: { node: { select: { title: true, part: true } } },
        orderBy: { startedAt: "asc" },
      }),
      db.revision.findMany({
        where: { userId: user.id, status: "COMPLETED", completedAt: { gte: start, lt: end } },
        include: { node: { select: { title: true } } },
      }),
      db.mockTest.findMany({
        where: { userId: user.id, testDate: { gte: start, lt: end } },
        orderBy: { testDate: "asc" },
      }),
      db.syllabusNode.count({
        where: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
      }),
      db.userTopicProgress.findMany({
        where: {
          userId: user.id,
          status: ProgressStatus.COMPLETED,
          node: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
        },
        select: { node: { select: { part: true } } },
      }),
      db.userTopicProgress.count({
        where: {
          userId: user.id,
          status: ProgressStatus.COMPLETED,
          ...(period === "overall" ? {} : { completedAt: { gte: start, lt: end } }),
          node: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
        },
      }),
      db.syllabusNode.groupBy({
        by: ["part"],
        where: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
        _count: { _all: true },
      }),
    ]);

  const countable = attendance.filter((record) => record.date.toISOString().slice(0, 10) <= todayKey && record.status !== AttendanceStatus.HOLIDAY);
  const present = countable.filter((record) => record.status === AttendanceStatus.PRESENT).length;
  const completedTargets = [
    ...plans.filter((plan) => plan.status === TargetStatus.COMPLETED),
    ...customTargets.filter((target) => target.status === TargetStatus.COMPLETED),
  ].length;
  const targetCount = plans.length + customTargets.length;
  const totalSeconds = sessions.reduce((sum, session) => sum + session.durationSeconds, 0);
  const averageScore = tests.length ? tests.reduce((sum, test) => sum + test.totalScore, 0) / tests.length : 0;
  const partATotal = partNodes.find((item) => item.part === "PART_A")?._count._all ?? 0;
  const partBTotal = totalNodes - partATotal;
  const partACompleted = completedNodes.filter((item) => item.node.part === "PART_A").length;
  const partBCompleted = completedNodes.filter((item) => item.node.part === "PART_B").length;

  const buckets = buildBuckets(start, end);
  const daily = buckets.map((bucket) => {
    const key = bucket.toISOString().slice(0, 10);
    const daySessions = sessions.filter((session) => appDateKey(session.startedAt) === key);
    const dayTargets = [
      ...plans.filter((plan) => plan.dayDate.toISOString().slice(0, 10) === key),
      ...customTargets.filter((target) => target.scheduledDate.toISOString().slice(0, 10) === key),
    ];
    const dayAttendance = attendance.find((record) => record.date.toISOString().slice(0, 10) === key);
    return {
      date: key,
      label: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(bucket),
      studyHours: Math.round((daySessions.reduce((sum, session) => sum + session.durationSeconds, 0) / 3600) * 10) / 10,
      completedTargets: dayTargets.filter((target) => target.status === TargetStatus.COMPLETED).length,
      targets: dayTargets.length,
      attendance: dayAttendance?.status ?? null,
    };
  });

  return NextResponse.json({
    period,
    range: { from: start.toISOString().slice(0, 10), to: addDateDays(end, -1).toISOString().slice(0, 10) },
    summary: {
      attendancePercent: countable.length ? Math.round((present / countable.length) * 100) : 0,
      countedStudyDays: countable.length,
      presentDays: present,
      partialDays: countable.filter((record) => record.status === AttendanceStatus.PARTIAL).length,
      absentDays: countable.filter((record) => record.status === AttendanceStatus.ABSENT).length,
      studyHours: Math.round((totalSeconds / 3600) * 10) / 10,
      completedTargets,
      pendingTargets: targetCount - completedTargets,
      targetCompletionPercent: targetCount ? Math.round((completedTargets / targetCount) * 100) : 0,
      revisionsCompleted: revisions.length,
      mockTests: tests.length,
      mockAverage: Math.round(averageScore * 10) / 10,
      syllabusCompleted: completedNodes.length,
      syllabusCompletedInPeriod: periodCompletedCount,
      syllabusTotal: totalNodes,
      syllabusPercent: totalNodes ? Math.round((completedNodes.length / totalNodes) * 100) : 0,
      partA: { completed: partACompleted, total: partATotal },
      partB: { completed: partBCompleted, total: partBTotal },
    },
    daily,
    tests: tests.map((test) => ({
      date: test.testDate.toISOString().slice(0, 10),
      name: test.name,
      score: test.totalScore,
      partA: test.partAScore,
      partB: test.partBScore,
    })),
    sessions: sessions.map((session) => ({
      date: appDateKey(session.startedAt),
      topic: session.node?.title ?? "General study",
      minutes: Math.round(session.durationSeconds / 60),
    })),
    revisionItems: revisions.map((revision) => ({
      topic: revision.node.title,
      completedAt: revision.completedAt,
      practiceScore: revision.practiceScore,
    })),
  });
}

function buildBuckets(start: Date, end: Date) {
  const all: Date[] = [];
  const rangeDays = Math.ceil((end.getTime() - start.getTime()) / 86_400_000);
  const chartStart = rangeDays > 100 ? addDateDays(end, -30) : start;
  for (let cursor = new Date(chartStart); cursor < end; cursor = addDateDays(cursor, 1)) {
    all.push(cursor);
    if (all.length >= 100) break;
  }
  return all;
}
