import {
  ProgressStatus,
  SyllabusNodeType,
} from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

const statusSchema = z.nativeEnum(ProgressStatus);
const updateSchema = z.object({
  nodeId: z.string().min(1),
  status: statusSchema.optional(),
  notes: z.string().max(5000).optional(),
  difficulty: z.number().int().min(1).max(5).nullable().optional(),
  priority: z.number().int().min(1).max(5).optional(),
  practiceScore: z.number().min(0).max(100).nullable().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const [nodes, progress] = await Promise.all([
    db.syllabusNode.findMany({ orderBy: [{ part: "asc" }, { order: "asc" }] }),
    db.userTopicProgress.findMany({ where: { userId: user.id } }),
  ]);
  const progressByNode = new Map(progress.map((item) => [item.nodeId, item]));
  const childrenByParent = new Map<string | null, typeof nodes>();
  for (const node of nodes) {
    const siblings = childrenByParent.get(node.parentId) ?? [];
    siblings.push(node);
    childrenByParent.set(node.parentId, siblings);
  }

  function buildTree(parentId: string | null): Array<Record<string, unknown>> {
    return (childrenByParent.get(parentId) ?? []).map((node) => {
      const children = buildTree(node.id);
      const saved = progressByNode.get(node.id);
      const childCompletions = children.map((child) => child.completionPercentage as number);
      const completionPercentage = childCompletions.length
        ? Math.round(childCompletions.reduce((sum, value) => sum + value, 0) / childCompletions.length)
        : saved?.status === ProgressStatus.COMPLETED
          ? 100
          : saved?.completionPercentage ?? 0;
      const status =
        childCompletions.length && childCompletions.every((value) => value === 100)
          ? ProgressStatus.COMPLETED
          : childCompletions.length && saved?.status === ProgressStatus.COMPLETED
            ? ProgressStatus.IN_PROGRESS
            : saved?.status ?? ProgressStatus.NOT_STARTED;
      return {
        id: node.id,
        title: node.title,
        type: node.type,
        part: node.part,
        order: node.order,
        status,
        completionPercentage,
        difficulty: saved?.difficulty ?? null,
        priority: saved?.priority ?? 3,
        notes: saved?.notes ?? "",
        revisionCount: saved?.revisionCount ?? 0,
        practiceScore: saved?.practiceScore ?? null,
        firstStudiedAt: saved?.firstStudiedAt ?? null,
        lastStudiedAt: saved?.lastStudiedAt ?? null,
        children,
      };
    });
  }

  return NextResponse.json({ parts: buildTree(null) });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid syllabus update." }, { status: 400 });
  }

  const node = await db.syllabusNode.findUnique({
    where: { id: parsed.data.nodeId },
    select: { id: true, type: true },
  });
  if (!node || node.type === SyllabusNodeType.PART) {
    return NextResponse.json({ error: "Syllabus item not found." }, { status: 404 });
  }

  const allNodes = await db.syllabusNode.findMany({
    select: { id: true, parentId: true },
  });
  const childIds = new Map<string, string[]>();
  for (const item of allNodes) {
    if (!item.parentId) continue;
    const children = childIds.get(item.parentId) ?? [];
    children.push(item.id);
    childIds.set(item.parentId, children);
  }
  const descendants: string[] = [];
  const collect = (id: string) => {
    for (const childId of childIds.get(id) ?? []) {
      descendants.push(childId);
      collect(childId);
    }
  };
  collect(node.id);

  if (parsed.data.status === ProgressStatus.COMPLETED && descendants.length) {
    const descendantIds = new Set(descendants);
    const requiredLeaves = allNodes
      .filter((item) => descendantIds.has(item.id) && !(childIds.get(item.id)?.length))
      .map((item) => item.id);
    const completedLeaves = await db.userTopicProgress.count({
      where: {
        userId: user.id,
        nodeId: { in: requiredLeaves },
        status: ProgressStatus.COMPLETED,
      },
    });
    if (completedLeaves !== requiredLeaves.length) {
      return NextResponse.json(
        { error: "Complete every child syllabus item before completing this parent." },
        { status: 409 },
      );
    }
  }

  const today = dateFromKey(appDateKey());
  const now = new Date();
  const progress = await db.$transaction(async (transaction) => {
    const existing = await transaction.userTopicProgress.findUnique({
      where: { userId_nodeId: { userId: user.id, nodeId: node.id } },
    });
    const updated = await transaction.userTopicProgress.upsert({
      where: { userId_nodeId: { userId: user.id, nodeId: node.id } },
      create: {
        userId: user.id,
        nodeId: node.id,
        status: parsed.data.status ?? ProgressStatus.IN_PROGRESS,
        notes: parsed.data.notes,
        difficulty: parsed.data.difficulty,
        priority: parsed.data.priority,
        practiceScore: parsed.data.practiceScore,
        firstStudiedAt: parsed.data.status === ProgressStatus.COMPLETED ? now : null,
        lastStudiedAt: now,
        completedAt: parsed.data.status === ProgressStatus.COMPLETED ? now : null,
        completionPercentage:
          parsed.data.status === ProgressStatus.COMPLETED ? 100 : 0,
      },
      update: {
        status: parsed.data.status,
        notes: parsed.data.notes,
        difficulty: parsed.data.difficulty,
        priority: parsed.data.priority,
        practiceScore: parsed.data.practiceScore,
        firstStudiedAt:
          parsed.data.status === ProgressStatus.COMPLETED
            ? existing?.firstStudiedAt ?? now
            : undefined,
        lastStudiedAt: now,
        completedAt:
          parsed.data.status === ProgressStatus.COMPLETED
            ? now
            : parsed.data.status
              ? null
              : undefined,
        completionPercentage:
          parsed.data.status === ProgressStatus.COMPLETED
            ? 100
            : parsed.data.status
              ? 0
              : undefined,
        revisionCount:
          parsed.data.status === ProgressStatus.COMPLETED &&
          existing?.status !== ProgressStatus.COMPLETED
            ? { increment: 1 }
            : undefined,
      },
    });

    if (
      parsed.data.status === ProgressStatus.COMPLETED &&
      existing?.status !== ProgressStatus.COMPLETED
    ) {
      for (const intervalDays of [1, 7, 30]) {
        const scheduledFor = addDateDays(today, intervalDays);
        await transaction.revision.upsert({
          where: {
            userId_nodeId_intervalDays_scheduledFor: {
              userId: user.id,
              nodeId: node.id,
              intervalDays,
              scheduledFor,
            },
          },
          create: {
            userId: user.id,
            nodeId: node.id,
            intervalDays,
            scheduledFor,
          },
          update: {},
        });
      }
    }
    if (
      parsed.data.practiceScore !== undefined &&
      parsed.data.practiceScore !== null &&
      parsed.data.practiceScore < 60
    ) {
      for (const intervalDays of [3, 6]) {
        const scheduledFor = addDateDays(today, intervalDays);
        await transaction.revision.upsert({
          where: {
            userId_nodeId_intervalDays_scheduledFor: {
              userId: user.id,
              nodeId: node.id,
              intervalDays,
              scheduledFor,
            },
          },
          create: {
            userId: user.id,
            nodeId: node.id,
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

  return NextResponse.json({ progress });
}
