import { AttendanceStatus, ProgressStatus, SyllabusNodeType, TargetStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

type Category =
  | "syllabus"
  | "attendance"
  | "hours"
  | "streak"
  | "mock"
  | "consistency"
  | "revisions"
  | "targets";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const url = new URL(request.url);
  const period = url.searchParams.get("period") ?? "week";
  const category = (url.searchParams.get("category") ?? "consistency") as Category;
  const allowed: Category[] = ["syllabus", "attendance", "hours", "streak", "mock", "consistency", "revisions", "targets"];
  if (!allowed.includes(category) || !["week", "month", "overall"].includes(period)) {
    return NextResponse.json({ error: "Invalid leaderboard filter." }, { status: 400 });
  }

  const todayKey = appDateKey();
  const today = dateFromKey(todayKey);
  let start = dateFromKey("1970-01-01");
  if (period === "week") {
    const weekday = today.getUTCDay();
    start = addDateDays(today, -((weekday + 6) % 7));
  } else if (period === "month") {
    start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  }
  const end = addDateDays(today, 1);
  const friendships = await db.friendship.findMany({
    where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
    include: {
      userA: { select: { id: true, username: true, fullName: true, privacy: true } },
      userB: { select: { id: true, username: true, fullName: true, privacy: true } },
    },
  });
  const friends = friendships.map((friendship) => friendship.userAId === user.id ? friendship.userB : friendship.userA);
  const own = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { id: true, username: true, fullName: true, privacy: true },
  });
  const participants = [own, ...friends].filter((person) => {
    if (person.id === user.id) return true;
    const privacy = person.privacy;
    if (!privacy) return false;
    if (category === "attendance") return privacy.showAttendance;
    if (category === "hours") return privacy.showStudyHours;
    if (category === "syllabus") return privacy.showSyllabusProgress;
    if (category === "mock") return privacy.showMockResults;
    if (category === "consistency") {
      return privacy.showAttendance && privacy.showStudyHours && privacy.showSyllabusProgress;
    }
    return privacy.showAchievements;
  });
  const ids = participants.map((person) => person.id);
  const [attendance, sessions, progress, mockTests, revisions, dailyPlans, customTargets] =
    await Promise.all([
      db.attendance.findMany({
        where: { userId: { in: ids }, date: { gte: start, lt: end } },
        select: { userId: true, date: true, status: true },
      }),
      db.studySession.findMany({
        where: { userId: { in: ids }, endedAt: { not: null }, startedAt: { gte: start, lt: end } },
        select: { userId: true, startedAt: true, durationSeconds: true },
      }),
      db.userTopicProgress.findMany({
        where: {
          userId: { in: ids },
          status: ProgressStatus.COMPLETED,
          ...(period === "overall" ? {} : { completedAt: { gte: start, lt: end } }),
          node: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
        },
        select: { userId: true, node: { select: { id: true } } },
      }),
      db.mockTest.findMany({
        where: { userId: { in: ids }, testDate: { gte: start, lt: end } },
        select: { userId: true, totalScore: true },
      }),
      db.revision.findMany({
        where: { userId: { in: ids }, status: "COMPLETED", completedAt: { gte: start, lt: end } },
        select: { userId: true },
      }),
      db.userDailyPlan.findMany({
        where: { userId: { in: ids }, dayDate: { gte: start, lt: end } },
        select: { userId: true, status: true },
      }),
      db.userCustomTarget.findMany({
        where: { userId: { in: ids }, scheduledDate: { gte: start, lt: end } },
        select: { userId: true, status: true },
      }),
    ]);

  const rows = participants.map((person) => {
    const personAttendance = attendance.filter((record) => record.userId === person.id && record.status !== AttendanceStatus.HOLIDAY);
    const present = personAttendance.filter((record) => record.status === AttendanceStatus.PRESENT).length;
    const attendanceRate = personAttendance.length ? present / personAttendance.length : 0;
    const personSessions = sessions.filter((session) => session.userId === person.id);
    const totalSeconds = personSessions.reduce((sum, session) => sum + session.durationSeconds, 0);
    const studyDays = new Set(personSessions.map((session) => appDateKey(session.startedAt))).size;
    const personProgress = progress.filter((record) => record.userId === person.id).length;
    const personMocks = mockTests.filter((test) => test.userId === person.id);
    const avgMock = personMocks.length ? personMocks.reduce((sum, test) => sum + test.totalScore, 0) / personMocks.length : 0;
    const personRevisions = revisions.filter((record) => record.userId === person.id).length;
    const targets = [
      ...dailyPlans.filter((target) => target.userId === person.id),
      ...customTargets.filter((target) => target.userId === person.id),
    ];
    const doneTargets = targets.filter((target) => target.status === TargetStatus.COMPLETED).length;
    const targetRate = targets.length ? doneTargets / targets.length : 0;
    const periodDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86_400_000));
    const studyRate = Math.min(1, studyDays / Math.min(periodDays, 7));
    const consistency = Math.round(
      attendanceRate * 40 + targetRate * 30 + studyRate * 20 + (personRevisions ? 10 : 0),
    );
    const streak = calculateCurrentStreak(personAttendance, todayKey);
    const valueByCategory: Record<Category, number> = {
      syllabus: personProgress,
      attendance: Math.round(attendanceRate * 100),
      hours: Math.round((totalSeconds / 3600) * 10) / 10,
      streak,
      mock: Math.round(avgMock * 10) / 10,
      consistency,
      revisions: personRevisions,
      targets: doneTargets,
    };
    return {
      id: person.id,
      username: person.username,
      fullName: person.fullName,
      value: valueByCategory[category],
      studyDays: personAttendance.length,
      publicMetric: person.id === user.id || Boolean(person.privacy),
    };
  });
  rows.sort((a, b) => b.value - a.value || a.fullName.localeCompare(b.fullName));
  return NextResponse.json({
    category,
    period,
    formula: category === "consistency"
      ? "Attendance 40% + completed weekly targets 30% + study-day consistency 20% + revision completion 10%."
      : null,
    rows: rows.map((row, index) => ({ ...row, rank: index + 1 })),
  });
}

function calculateCurrentStreak(
  records: Array<{ date: Date; status: AttendanceStatus }>,
  todayKey: string,
) {
  const statuses = new Map(records.map((record) => [record.date.toISOString().slice(0, 10), record.status]));
  let cursor = dateFromKey(todayKey);
  if (!statuses.has(todayKey)) cursor = addDateDays(cursor, -1);
  let streak = 0;
  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    const status = statuses.get(key);
    if (status === AttendanceStatus.HOLIDAY) {
      cursor = addDateDays(cursor, -1);
      continue;
    }
    if (status !== AttendanceStatus.PRESENT && status !== AttendanceStatus.PARTIAL) break;
    streak += 1;
    cursor = addDateDays(cursor, -1);
  }
  return streak;
}
