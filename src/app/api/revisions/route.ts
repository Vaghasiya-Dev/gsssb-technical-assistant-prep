import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const today = dateFromKey(appDateKey());
  const upcomingThrough = addDateDays(today, 30);
  const [due, upcoming, completed] = await Promise.all([
    db.revision.findMany({
      where: { userId: user.id, status: "PENDING", scheduledFor: { lte: today } },
      include: { node: { select: { id: true, title: true, part: true, type: true } } },
      orderBy: [{ scheduledFor: "asc" }, { intervalDays: "asc" }],
    }),
    db.revision.findMany({
      where: { userId: user.id, status: "PENDING", scheduledFor: { gt: today, lte: upcomingThrough } },
      include: { node: { select: { id: true, title: true, part: true, type: true } } },
      orderBy: [{ scheduledFor: "asc" }, { intervalDays: "asc" }],
    }),
    db.revisionHistory.findMany({
      where: { userId: user.id },
      include: { revision: { select: { intervalDays: true } } },
      orderBy: { completedAt: "desc" },
      take: 30,
    }),
  ]);
  return NextResponse.json({ due, upcoming, completed });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = z.object({
    revisionId: z.string().min(1),
    action: z.enum(["complete", "reschedule"]),
    notes: z.string().max(5000).optional(),
    practiceScore: z.number().min(0).max(100).optional(),
    scheduledFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid revision update." }, { status: 400 });
  }
  const revision = await db.revision.findFirst({
    where: { id: parsed.data.revisionId, userId: user.id, status: "PENDING" },
  });
  if (!revision) return NextResponse.json({ error: "Revision not found." }, { status: 404 });

  if (parsed.data.action === "reschedule") {
    if (!parsed.data.scheduledFor || parsed.data.scheduledFor < appDateKey()) {
      return NextResponse.json({ error: "Choose today or a future date for the revision." }, { status: 400 });
    }
    const updated = await db.revision.update({
      where: { id: revision.id },
      data: { scheduledFor: dateFromKey(parsed.data.scheduledFor) },
    });
    return NextResponse.json({ revision: updated });
  }

  const now = new Date();
  const result = await db.$transaction(async (transaction) => {
    const updated = await transaction.revision.update({
      where: { id: revision.id },
      data: {
        status: "COMPLETED",
        completedAt: now,
        notes: parsed.data.notes,
        practiceScore: parsed.data.practiceScore,
      },
    });
    await transaction.revisionHistory.create({
      data: {
        userId: user.id,
        revisionId: revision.id,
        nodeId: revision.nodeId,
        completedAt: now,
        notes: parsed.data.notes,
        practiceScore: parsed.data.practiceScore,
      },
    });
    await transaction.userTopicProgress.updateMany({
      where: { userId: user.id, nodeId: revision.nodeId },
      data: { revisionCount: { increment: 1 }, lastStudiedAt: now },
    });
    if (parsed.data.practiceScore !== undefined && parsed.data.practiceScore < 60) {
      for (const intervalDays of [3, 6]) {
        const scheduledFor = addDateDays(dateFromKey(appDateKey(now)), intervalDays);
        await transaction.revision.upsert({
          where: {
            userId_nodeId_intervalDays_scheduledFor: {
              userId: user.id,
              nodeId: revision.nodeId,
              intervalDays,
              scheduledFor,
            },
          },
          create: {
            userId: user.id,
            nodeId: revision.nodeId,
            intervalDays,
            scheduledFor,
            notes: "Additional short practice revision for a score below 60%.",
          },
          update: {},
        });
      }
    }
    return updated;
  });
  return NextResponse.json({ revision: result });
}
