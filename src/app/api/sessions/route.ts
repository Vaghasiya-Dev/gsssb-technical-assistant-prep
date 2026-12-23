import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { syncAttendanceForDate } from "@/lib/study-logic";

const sessionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    nodeId: z.string().optional(),
    isPomodoro: z.boolean().default(false),
  }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("stop"), notes: z.string().max(5000).optional() }),
]);

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const todayKey = appDateKey();
  const today = dateFromKey(todayKey);
  const [active, recent, topics, total] = await Promise.all([
    db.studySession.findFirst({
      where: { userId: user.id, status: { in: ["RUNNING", "PAUSED"] } },
      include: { node: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.studySession.findMany({
      where: { userId: user.id, endedAt: { not: null } },
      include: { node: { select: { title: true } } },
      orderBy: { endedAt: "desc" },
      take: 10,
    }),
    db.syllabusNode.findMany({
      where: { type: { in: ["TOPIC", "SUBTOPIC", "DETAIL"] } },
      select: { id: true, title: true, part: true },
      orderBy: [{ part: "asc" }, { order: "asc" }],
    }),
    db.studySession.aggregate({
      where: { userId: user.id, startedAt: { gte: today }, endedAt: { not: null } },
      _sum: { durationSeconds: true },
    }),
  ]);
  return NextResponse.json({
    active,
    recent,
    topics,
    todaySeconds: total._sum.durationSeconds ?? 0,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = sessionActionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid timer action." }, { status: 400 });
  }
  const now = new Date();
  const active = await db.studySession.findFirst({
    where: { userId: user.id, status: { in: ["RUNNING", "PAUSED"] } },
    orderBy: { createdAt: "desc" },
  });

  if (parsed.data.action === "start") {
    if (active) return NextResponse.json({ error: "Finish or resume your active study session first." }, { status: 409 });
    if (parsed.data.nodeId) {
      const node = await db.syllabusNode.findFirst({
        where: { id: parsed.data.nodeId, type: { not: "PART" } },
        select: { id: true },
      });
      if (!node) return NextResponse.json({ error: "Syllabus item not found." }, { status: 404 });
    }
    const session = await db.studySession.create({
      data: {
        userId: user.id,
        nodeId: parsed.data.nodeId,
        startedAt: now,
        status: "RUNNING",
        isPomodoro: parsed.data.isPomodoro,
      },
      include: { node: { select: { id: true, title: true } } },
    });
    return NextResponse.json({ session }, { status: 201 });
  }

  if (!active) return NextResponse.json({ error: "There is no active study session." }, { status: 404 });

  if (parsed.data.action === "pause") {
    if (active.status !== "RUNNING") return NextResponse.json({ error: "The session is not running." }, { status: 409 });
    const elapsed = Math.max(0, Math.floor((now.getTime() - active.startedAt.getTime()) / 1000));
    const session = await db.studySession.update({
      where: { id: active.id },
      data: { status: "PAUSED", durationSeconds: active.durationSeconds + elapsed },
    });
    return NextResponse.json({ session });
  }

  if (parsed.data.action === "resume") {
    if (active.status !== "PAUSED") return NextResponse.json({ error: "Pause the session before resuming it." }, { status: 409 });
    const session = await db.studySession.update({
      where: { id: active.id },
      data: { status: "RUNNING", startedAt: now },
      include: { node: { select: { id: true, title: true } } },
    });
    return NextResponse.json({ session });
  }

  const elapsed =
    active.status === "RUNNING"
      ? Math.max(0, Math.floor((now.getTime() - active.startedAt.getTime()) / 1000))
      : 0;
  const durationSeconds = active.durationSeconds + elapsed;
  if (durationSeconds < 1) {
    return NextResponse.json({ error: "A study session must record at least one second." }, { status: 400 });
  }
  const session = await db.studySession.update({
    where: { id: active.id },
    data: {
      status: "COMPLETED",
      endedAt: now,
      durationSeconds,
      notes: parsed.data.notes,
    },
    include: { node: { select: { title: true } } },
  });
  await syncAttendanceForDate(user.id, appDateKey(now));
  await db.userActivity.create({
    data: {
      userId: user.id,
      kind: "STUDY_SESSION_COMPLETED",
      message: `Completed a ${Math.max(1, Math.round(durationSeconds / 60))}-minute study session${session.node ? ` on ${session.node.title}` : ""}.`,
    },
  });
  return NextResponse.json({ session });
}
