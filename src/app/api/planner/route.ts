import { AttendanceStatus, TargetStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { syncAttendanceForDate } from "@/lib/study-logic";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const targetStatusSchema = z.nativeEnum(TargetStatus);

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const todayKey = appDateKey();
  const url = new URL(request.url);
  const fromKey = dateSchema.safeParse(url.searchParams.get("from") ?? todayKey);
  const toKey = dateSchema.safeParse(url.searchParams.get("to") ?? todayKey);
  if (!fromKey.success || !toKey.success || toKey.data < fromKey.data) {
    return NextResponse.json({ error: "Invalid planner date range." }, { status: 400 });
  }

  const from = dateFromKey(fromKey.data);
  const toExclusive = addDateDays(dateFromKey(toKey.data), 1);
  const [roadmapDays, dailyPlans, customTargets] = await Promise.all([
    db.roadmapDay.findMany({
      where: { date: { gte: from, lt: toExclusive } },
      orderBy: { date: "asc" },
      include: { topics: { include: { node: { select: { id: true, title: true, type: true } } } } },
    }),
    db.userDailyPlan.findMany({
      where: { userId: user.id, dayDate: { gte: from, lt: toExclusive } },
    }),
    db.userCustomTarget.findMany({
      where: { userId: user.id, scheduledDate: { gte: from, lt: toExclusive } },
      orderBy: [{ scheduledDate: "asc" }, { createdAt: "asc" }],
    }),
  ]);
  const plans = new Map(dailyPlans.map((plan) => [plan.dayDate.toISOString().slice(0, 10), plan]));

  return NextResponse.json({
    today: todayKey,
    roadmapDays: roadmapDays.map((day) => ({
      ...day,
      date: day.date.toISOString().slice(0, 10),
      status: plans.get(day.date.toISOString().slice(0, 10))?.status ?? TargetStatus.PENDING,
    })),
    customTargets: customTargets.map((target) => ({
      ...target,
      scheduledDate: target.scheduledDate.toISOString().slice(0, 10),
      originalDate: target.originalDate?.toISOString().slice(0, 10) ?? null,
    })),
    attendanceStatuses: Object.values(AttendanceStatus),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const parsed = z.object({
    title: z.string().trim().min(2).max(300),
    scheduledDate: dateSchema,
    plannedMinutes: z.number().int().min(5).max(1440).default(30),
    notes: z.string().max(5000).optional(),
  }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid target." }, { status: 400 });
  }
  const target = await db.userCustomTarget.create({
    data: {
      userId: user.id,
      title: parsed.data.title,
      scheduledDate: dateFromKey(parsed.data.scheduledDate),
      plannedMinutes: parsed.data.plannedMinutes,
      notes: parsed.data.notes,
    },
  });
  return NextResponse.json({ target }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const parsed = z.object({
    date: dateSchema,
    status: targetStatusSchema,
    notes: z.string().max(5000).optional(),
    actualMinutes: z.number().int().min(0).max(1440).optional(),
    customTargetId: z.string().optional(),
    rescheduledTo: dateSchema.optional(),
  }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid target update." }, { status: 400 });
  }
  const dateKey = parsed.data.date;
  if (dateKey > appDateKey() && parsed.data.status === TargetStatus.COMPLETED) {
    return NextResponse.json({ error: "A future target cannot be marked complete." }, { status: 400 });
  }
  const date = dateFromKey(dateKey);
  const completedAt =
    parsed.data.status === TargetStatus.COMPLETED ? new Date() : null;

  if (parsed.data.customTargetId) {
    const target = await db.userCustomTarget.findFirst({
      where: { id: parsed.data.customTargetId, userId: user.id },
    });
    if (!target) return NextResponse.json({ error: "Target not found." }, { status: 404 });
    const scheduledDate = parsed.data.rescheduledTo
      ? dateFromKey(parsed.data.rescheduledTo)
      : target.scheduledDate;
    const updated = await db.userCustomTarget.update({
      where: { id: target.id },
      data: {
        status: parsed.data.rescheduledTo ? TargetStatus.RESCHEDULED : parsed.data.status,
        scheduledDate,
        originalDate: parsed.data.rescheduledTo ? target.originalDate ?? target.scheduledDate : target.originalDate,
        completedAt,
        notes: parsed.data.notes ?? target.notes,
        actualMinutes: parsed.data.actualMinutes ?? target.actualMinutes,
      },
    });
    await syncAttendanceForDate(user.id, target.scheduledDate.toISOString().slice(0, 10));
    if (scheduledDate.getTime() !== target.scheduledDate.getTime()) {
      await syncAttendanceForDate(user.id, scheduledDate.toISOString().slice(0, 10));
    }
    return NextResponse.json({ status: updated.status, target: updated });
  }

  const roadmapDay = await db.roadmapDay.findUnique({ where: { date } });
  if (!roadmapDay) {
    return NextResponse.json({ error: "No supplied roadmap target exists for that date." }, { status: 404 });
  }
  const plan = await db.userDailyPlan.upsert({
    where: { userId_dayDate: { userId: user.id, dayDate: date } },
    create: {
      userId: user.id,
      dayDate: date,
      status: parsed.data.status,
      completedAt,
      notes: parsed.data.notes,
      actualMinutes: parsed.data.actualMinutes ?? 0,
      rescheduledTo: parsed.data.rescheduledTo ? dateFromKey(parsed.data.rescheduledTo) : null,
    },
    update: {
      status: parsed.data.rescheduledTo ? TargetStatus.RESCHEDULED : parsed.data.status,
      completedAt,
      notes: parsed.data.notes,
      actualMinutes: parsed.data.actualMinutes,
      rescheduledTo: parsed.data.rescheduledTo ? dateFromKey(parsed.data.rescheduledTo) : null,
    },
  });
  await syncAttendanceForDate(user.id, dateKey);
  return NextResponse.json({ status: plan.status, plan });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.customTargetId !== "string") {
    return NextResponse.json({ error: "Custom target ID is required." }, { status: 400 });
  }
  const target = await db.userCustomTarget.findFirst({
    where: { id: body.customTargetId, userId: user.id },
  });
  if (!target) return NextResponse.json({ error: "Target not found." }, { status: 404 });
  await db.userCustomTarget.delete({ where: { id: target.id } });
  await syncAttendanceForDate(user.id, target.scheduledDate.toISOString().slice(0, 10));
  return NextResponse.json({ message: "Personal target deleted." });
}
