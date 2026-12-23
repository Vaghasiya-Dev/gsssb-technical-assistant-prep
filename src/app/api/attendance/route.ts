import { AttendanceStatus, TargetStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const url = new URL(request.url);
  const month = monthSchema.safeParse(url.searchParams.get("month") ?? appDateKey().slice(0, 7));
  if (!month.success) return NextResponse.json({ error: "Invalid month." }, { status: 400 });

  const [year, monthNumber] = month.data.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  const [records, roadmapDays, plans, customTargets] = await Promise.all([
    db.attendance.findMany({
      where: { userId: user.id, date: { gte: start, lt: end } },
      orderBy: { date: "asc" },
    }),
    db.roadmapDay.findMany({
      where: { date: { gte: start, lt: end } },
      select: { date: true, objective: true },
    }),
    db.userDailyPlan.findMany({
      where: { userId: user.id, dayDate: { gte: start, lt: end } },
      select: { dayDate: true, status: true },
    }),
    db.userCustomTarget.findMany({
      where: { userId: user.id, scheduledDate: { gte: start, lt: end } },
      select: { scheduledDate: true, status: true, title: true },
    }),
  ]);
  const todayKey = appDateKey();
  const byDate = new Map(
    records.map((record) => [
      record.date.toISOString().slice(0, 10),
      { status: record.status, notes: record.notes },
    ]),
  );
  const roadmapByDate = new Map(
    roadmapDays.map((day) => [day.date.toISOString().slice(0, 10), day.objective]),
  );
  const planByDate = new Map(
    plans.map((plan) => [plan.dayDate.toISOString().slice(0, 10), plan.status]),
  );
  const targetsByDate = new Map<string, Array<{ title: string; status: TargetStatus }>>();
  for (const target of customTargets) {
    const key = target.scheduledDate.toISOString().slice(0, 10);
    const items = targetsByDate.get(key) ?? [];
    items.push({ title: target.title, status: target.status });
    targetsByDate.set(key, items);
  }

  const days = [];
  for (let cursor = new Date(start); cursor < end; cursor = addDateDays(cursor, 1)) {
    const key = cursor.toISOString().slice(0, 10);
    days.push({
      date: key,
      isFuture: key > todayKey,
      status: byDate.get(key)?.status ?? (key > todayKey ? "FUTURE" : null),
      notes: byDate.get(key)?.notes ?? "",
      roadmapObjective: roadmapByDate.get(key) ?? null,
      targetStatus: planByDate.get(key) ?? null,
      customTargets: targetsByDate.get(key) ?? [],
    });
  }

  const counted = records.filter((record) => record.date.toISOString().slice(0, 10) <= todayKey && record.status !== AttendanceStatus.HOLIDAY);
  const present = counted.filter((record) => record.status === AttendanceStatus.PRESENT).length;
  return NextResponse.json({
    month: month.data,
    today: todayKey,
    days,
    totals: {
      present,
      partial: counted.filter((record) => record.status === AttendanceStatus.PARTIAL).length,
      absent: counted.filter((record) => record.status === AttendanceStatus.ABSENT).length,
      holidays: records.filter((record) => record.status === AttendanceStatus.HOLIDAY).length,
      percentage: counted.length ? Math.round((present / counted.length) * 100) : 0,
    },
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = z.object({
    date: dateSchema,
    status: z.nativeEnum(AttendanceStatus),
    notes: z.string().max(5000).optional(),
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid attendance record." }, { status: 400 });
  }

  const todayKey = appDateKey();
  const dateKey = parsed.data.date;
  if (dateKey > todayKey && parsed.data.status !== AttendanceStatus.HOLIDAY) {
    return NextResponse.json({ error: "Future dates cannot be marked present, partial, or absent." }, { status: 400 });
  }
  const date = dateFromKey(dateKey);

  if (parsed.data.status === AttendanceStatus.PRESENT) {
    const [day, plan, customTargets, sessions] = await Promise.all([
      db.roadmapDay.findUnique({ where: { date }, select: { date: true } }),
      db.userDailyPlan.findUnique({
        where: { userId_dayDate: { userId: user.id, dayDate: date } },
        select: { status: true },
      }),
      db.userCustomTarget.findMany({
        where: { userId: user.id, scheduledDate: date },
        select: { status: true },
      }),
      db.studySession.count({
        where: { userId: user.id, startedAt: { gte: date, lt: addDateDays(date, 1) }, durationSeconds: { gt: 0 } },
      }),
    ]);
    const required = [
      ...(day ? [plan?.status ?? TargetStatus.PENDING] : []),
      ...customTargets.map((target) => target.status),
    ];
    const allTargetsComplete = required.length
      ? required.every((status) => status === TargetStatus.COMPLETED)
      : sessions > 0;
    if (!allTargetsComplete) {
      return NextResponse.json(
        { error: "Present requires every required target to be complete, or a logged study session if no target was scheduled." },
        { status: 409 },
      );
    }
  }
  if (parsed.data.status === AttendanceStatus.ABSENT) {
    const [plan, customCount, sessionCount] = await Promise.all([
      db.userDailyPlan.findUnique({
        where: { userId_dayDate: { userId: user.id, dayDate: date } },
        select: { status: true },
      }),
      db.userCustomTarget.count({
        where: { userId: user.id, scheduledDate: date, status: TargetStatus.COMPLETED },
      }),
      db.studySession.count({
        where: { userId: user.id, startedAt: { gte: date, lt: addDateDays(date, 1) }, durationSeconds: { gt: 0 } },
      }),
    ]);
    if (plan?.status === TargetStatus.COMPLETED || customCount > 0 || sessionCount > 0) {
      return NextResponse.json(
        { error: "A day with completed targets or logged study time cannot be marked absent." },
        { status: 409 },
      );
    }
  }

  const attendance = await db.attendance.upsert({
    where: { userId_date: { userId: user.id, date } },
    create: { userId: user.id, date, status: parsed.data.status, notes: parsed.data.notes },
    update: { status: parsed.data.status, notes: parsed.data.notes },
  });
  return NextResponse.json({ attendance });
}
