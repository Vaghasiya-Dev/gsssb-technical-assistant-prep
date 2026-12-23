import { AttendanceStatus, ProgressStatus, SyllabusNodeType, TargetStatus } from "@prisma/client";
import { addDateDays, appDateKey, dateFromKey, getDeadlineDaysRemaining } from "@/lib/dates";
import { db } from "@/lib/db";

type AttendanceRecord = { date: Date; status: AttendanceStatus };

function calculateStreak(records: AttendanceRecord[], todayKey: string) {
  const statuses = new Map(
    records.map((record) => [record.date.toISOString().slice(0, 10), record.status]),
  );
  const todayStatus = statuses.get(todayKey);
  let cursor = dateFromKey(todayKey);
  if (!todayStatus) cursor = addDateDays(cursor, -1);

  let current = 0;
  for (;;) {
    const key = cursor.toISOString().slice(0, 10);
    const status = statuses.get(key);
    if (status === AttendanceStatus.HOLIDAY) {
      cursor = addDateDays(cursor, -1);
      continue;
    }
    if (status !== AttendanceStatus.PRESENT && status !== AttendanceStatus.PARTIAL) break;
    current += 1;
    cursor = addDateDays(cursor, -1);
  }

  const sorted = [...records].sort((a, b) => a.date.getTime() - b.date.getTime());
  let longest = 0;
  let run = 0;
  let lastKey = "";
  for (const record of sorted) {
    const key = record.date.toISOString().slice(0, 10);
    if (record.status === AttendanceStatus.HOLIDAY) continue;
    if (record.status === AttendanceStatus.PRESENT || record.status === AttendanceStatus.PARTIAL) {
      const previous = lastKey ? addDateDays(dateFromKey(lastKey), 1).toISOString().slice(0, 10) : "";
      run = previous === key ? run + 1 : 1;
      lastKey = key;
      longest = Math.max(longest, run);
    } else {
      run = 0;
      lastKey = key;
    }
  }
  return { current, longest };
}

export async function getDashboardMetrics(userId: string) {
  const todayKey = appDateKey();
  const today = dateFromKey(todayKey);
  const tomorrow = addDateDays(today, 1);
  const weekStart = addDateDays(today, -6);
  const nodeWhere = {
    type: {
      in: [
        SyllabusNodeType.TOPIC,
        SyllabusNodeType.SUBTOPIC,
        SyllabusNodeType.DETAIL,
      ],
    },
  };

  const [totalNodes, completedRows, todayRoadmap, attendanceRows, sessionTotal, weekSessions, dueRevisions, mockStats, pendingTargets, customTargets, recentActivities] =
    await Promise.all([
      db.syllabusNode.groupBy({
        by: ["part"],
        where: nodeWhere,
        _count: { _all: true },
      }),
      db.userTopicProgress.findMany({
        where: { userId, status: ProgressStatus.COMPLETED },
        select: { node: { select: { part: true } } },
      }),
      db.roadmapDay.findUnique({
        where: { date: today },
      }),
      db.attendance.findMany({
        where: { userId, date: { lt: tomorrow } },
        select: { date: true, status: true },
        orderBy: { date: "asc" },
      }),
      db.studySession.aggregate({
        where: { userId, endedAt: { not: null } },
        _sum: { durationSeconds: true },
      }),
      db.studySession.findMany({
        where: { userId, endedAt: { not: null }, startedAt: { gte: weekStart, lt: tomorrow } },
        select: { startedAt: true, durationSeconds: true },
      }),
      db.revision.count({
        where: { userId, status: "PENDING", scheduledFor: { lte: today } },
      }),
      db.mockTest.aggregate({
        where: { userId },
        _avg: { totalScore: true },
        _count: { _all: true },
      }),
      db.userDailyPlan.count({
        where: { userId, status: { in: [TargetStatus.PENDING, TargetStatus.PARTIAL] }, dayDate: { lt: tomorrow } },
      }),
      db.userCustomTarget.count({
        where: { userId, status: { in: [TargetStatus.PENDING, TargetStatus.PARTIAL] }, scheduledDate: { lt: tomorrow } },
      }),
      db.userActivity.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { id: true, kind: true, message: true, createdAt: true },
      }),
    ]);

  const totalByPart = {
    PART_A: totalNodes.find((item) => item.part === "PART_A")?._count._all ?? 0,
    PART_B: totalNodes.find((item) => item.part === "PART_B")?._count._all ?? 0,
  };
  const completedByPart = {
    PART_A: completedRows.filter((item) => item.node.part === "PART_A").length,
    PART_B: completedRows.filter((item) => item.node.part === "PART_B").length,
  };
  const total = totalByPart.PART_A + totalByPart.PART_B;
  const completed = completedRows.length;
  const attendanceCounted = attendanceRows.filter(
    (item) => item.status !== AttendanceStatus.HOLIDAY,
  );
  const presentDays = attendanceCounted.filter(
    (item) => item.status === AttendanceStatus.PRESENT,
  ).length;
  const attendancePercent = attendanceCounted.length
    ? Math.round((presentDays / attendanceCounted.length) * 100)
    : 0;
  const streak = calculateStreak(attendanceRows, todayKey);
  const weeklyHours = Array.from({ length: 7 }, (_, index) => {
    const day = addDateDays(weekStart, index);
    const key = day.toISOString().slice(0, 10);
    const seconds = weekSessions
    .filter((session) => appDateKey(session.startedAt) === key)
      .reduce((sum, session) => sum + session.durationSeconds, 0);
    return {
      date: key,
      label: new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(day),
      hours: Math.round((seconds / 3600) * 10) / 10,
    };
  });
  const todayPlan = todayRoadmap
    ? await db.userDailyPlan.upsert({
        where: { userId_dayDate: { userId, dayDate: today } },
        create: { userId, dayDate: today },
        update: {},
      })
    : null;

  return {
    today: todayKey,
    daysRemaining: getDeadlineDaysRemaining(todayKey),
    syllabus: {
      total,
      completed,
      pending: total - completed,
      percent: total ? Math.round((completed / total) * 100) : 0,
      partA: {
        total: totalByPart.PART_A,
        completed: completedByPart.PART_A,
        percent: totalByPart.PART_A
          ? Math.round((completedByPart.PART_A / totalByPart.PART_A) * 100)
          : 0,
      },
      partB: {
        total: totalByPart.PART_B,
        completed: completedByPart.PART_B,
        percent: totalByPart.PART_B
          ? Math.round((completedByPart.PART_B / totalByPart.PART_B) * 100)
          : 0,
      },
    },
    attendance: {
      percent: attendancePercent,
      presentDays,
      absentDays: attendanceCounted.filter((item) => item.status === AttendanceStatus.ABSENT).length,
      partialDays: attendanceCounted.filter((item) => item.status === AttendanceStatus.PARTIAL).length,
      holidays: attendanceRows.filter((item) => item.status === AttendanceStatus.HOLIDAY).length,
    },
    study: {
      totalHours: Math.round(((sessionTotal._sum.durationSeconds ?? 0) / 3600) * 10) / 10,
      weekly: weeklyHours,
    },
    streak,
    revisionsDue: dueRevisions,
    mockTests: {
      count: mockStats._count._all,
      average: Math.round((mockStats._avg.totalScore ?? 0) * 10) / 10,
    },
    pendingTargets: pendingTargets + customTargets,
    todayPlan: todayPlan && todayRoadmap
      ? {
          ...todayPlan,
          date: todayKey,
          roadmap: todayRoadmap,
        }
      : null,
    recentActivities,
  };
}
