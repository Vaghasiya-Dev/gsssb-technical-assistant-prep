import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const [friendships, own, settings] = await Promise.all([
    db.friendship.findMany({
      where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
      select: { userAId: true, userBId: true },
    }),
    db.userActivity.findMany({
      where: { userId: user.id },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
        reactions: { where: { userId: user.id }, select: { id: true } },
        _count: { select: { reactions: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.userPrivacySettings.findUnique({ where: { userId: user.id }, select: { showActivityFeed: true } }),
  ]);
  const friendIds = friendships.map((row) => row.userAId === user.id ? row.userBId : row.userAId);
  const shared = settings?.showActivityFeed && friendIds.length
    ? await db.userActivity.findMany({
        where: {
          userId: { in: friendIds },
          isShared: true,
          user: { privacy: { showActivityFeed: true } },
        },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
          reactions: { where: { userId: user.id }, select: { id: true } },
          _count: { select: { reactions: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      })
    : [];
  return NextResponse.json({
    currentUserId: user.id,
    activities: [...own, ...shared]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 60)
      .map((activity) => ({
        id: activity.id,
        userId: activity.userId,
        username: activity.user.username,
        fullName: activity.user.fullName,
        kind: activity.kind,
        message: activity.message,
        isShared: activity.isShared,
        createdAt: activity.createdAt,
        likedByMe: activity.reactions.length > 0,
        reactionCount: activity._count.reactions,
      })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = z.discriminatedUnion("action", [
    z.object({ action: z.literal("share"), activityId: z.string().min(1), shared: z.boolean() }),
    z.object({ action: z.literal("react"), activityId: z.string().min(1) }),
    z.object({ action: z.literal("motivate"), targetId: z.string().min(1), message: z.string().trim().min(2).max(300) }),
  ]).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid activity action." }, { status: 400 });

  if (parsed.data.action === "share") {
    const [activity, privacy] = await Promise.all([
      db.userActivity.findFirst({ where: { id: parsed.data.activityId, userId: user.id } }),
      db.userPrivacySettings.findUnique({ where: { userId: user.id }, select: { showActivityFeed: true } }),
    ]);
    if (!activity) return NextResponse.json({ error: "Activity not found." }, { status: 404 });
    if (parsed.data.shared && !privacy?.showActivityFeed) {
      return NextResponse.json({ error: "Enable activity sharing in privacy settings first." }, { status: 403 });
    }
    await db.userActivity.update({
      where: { id: activity.id },
      data: { isShared: parsed.data.shared },
    });
    return NextResponse.json({ message: parsed.data.shared ? "Activity shared with friends." : "Activity made private." });
  }

  if (parsed.data.action === "react") {
    const activity = await db.userActivity.findFirst({
      where: { id: parsed.data.activityId, isShared: true, userId: { not: user.id }, user: { privacy: { showActivityFeed: true } } },
    });
    if (!activity) return NextResponse.json({ error: "Shared activity not found." }, { status: 404 });
    const friendship = await db.friendship.findFirst({
      where: {
        OR: [
          { userAId: user.id, userBId: activity.userId },
          { userAId: activity.userId, userBId: user.id },
        ],
      },
    });
    if (!friendship) return NextResponse.json({ error: "Only friends can react to shared activity." }, { status: 403 });
    const existing = await db.activityReaction.findUnique({
      where: { activityId_userId: { activityId: activity.id, userId: user.id } },
    });
    if (existing) await db.activityReaction.delete({ where: { id: existing.id } });
    else await db.activityReaction.create({ data: { activityId: activity.id, userId: user.id } });
    return NextResponse.json({ liked: !existing });
  }

  if (parsed.data.targetId === user.id) return NextResponse.json({ error: "You cannot message yourself." }, { status: 400 });
  const [friendship, privacy] = await Promise.all([
    db.friendship.findFirst({
      where: {
        OR: [
          { userAId: user.id, userBId: parsed.data.targetId },
          { userAId: parsed.data.targetId, userBId: user.id },
        ],
      },
    }),
    db.userPrivacySettings.findUnique({ where: { userId: parsed.data.targetId } }),
  ]);
  if (!friendship || !privacy?.allowMotivationalNotes) {
    return NextResponse.json({ error: "This friend is not accepting motivational messages." }, { status: 403 });
  }
  if (privacy.notifyMotivational) {
    await db.notification.create({
      data: {
        userId: parsed.data.targetId,
        kind: "MOTIVATION",
        title: "A message from your study friend",
        message: `${user.fullName}: ${parsed.data.message}`,
        href: "/notifications",
      },
    });
  }
  return NextResponse.json({ message: "Motivational message sent." });
}
