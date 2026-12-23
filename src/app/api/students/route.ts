import { FriendRequestStatus, ProgressStatus, SyllabusNodeType } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (query.length < 2) return NextResponse.json({ students: [] });

  const blocked = await db.userBlock.findMany({
    where: { OR: [{ blockerId: user.id }, { blockedId: user.id }] },
    select: { blockerId: true, blockedId: true },
  });
  const excludedIds = new Set([user.id, ...blocked.flatMap((row) => [row.blockerId, row.blockedId])]);
  const candidates = await db.user.findMany({
    where: {
      id: { notIn: [...excludedIds] },
      emailVerifiedAt: { not: null },
      OR: [
        { username: { contains: query, mode: "insensitive" } },
        { fullName: { contains: query, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      profile: { select: { avatarUrl: true, bio: true, visibility: true } },
      privacy: { select: { profilePublic: true, showSyllabusProgress: true, allowFriendRequests: true } },
    },
    take: 30,
    orderBy: { username: "asc" },
  });
  if (!candidates.length) return NextResponse.json({ students: [] });

  const ids = candidates.map((candidate) => candidate.id);
  const [friendships, sentRequests, receivedRequests, counts] = await Promise.all([
    db.friendship.findMany({
      where: { OR: [{ userAId: user.id, userBId: { in: ids } }, { userAId: { in: ids }, userBId: user.id }] },
      select: { userAId: true, userBId: true },
    }),
    db.friendRequest.findMany({
      where: { senderId: user.id, recipientId: { in: ids }, status: FriendRequestStatus.PENDING },
      select: { recipientId: true },
    }),
    db.friendRequest.findMany({
      where: { recipientId: user.id, senderId: { in: ids }, status: FriendRequestStatus.PENDING },
      select: { senderId: true },
    }),
    db.userTopicProgress.groupBy({
      by: ["userId"],
      where: { userId: { in: ids }, status: ProgressStatus.COMPLETED, node: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } } },
      _count: { _all: true },
    }),
  ]);
  const friendIds = new Set(friendships.map((row) => row.userAId === user.id ? row.userBId : row.userAId));
  const sentIds = new Set(sentRequests.map((row) => row.recipientId));
  const receivedIds = new Set(receivedRequests.map((row) => row.senderId));
  const completedById = new Map(counts.map((row) => [row.userId, row._count._all]));
  const totalNodes = await db.syllabusNode.count({
    where: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
  });

  return NextResponse.json({
    students: candidates.map((candidate) => ({
      id: candidate.id,
      username: candidate.username,
      fullName: candidate.fullName,
      avatarUrl: candidate.profile?.avatarUrl ?? null,
      bio: candidate.profile?.bio ?? null,
      syllabusPercent:
        candidate.privacy?.profilePublic && candidate.privacy.showSyllabusProgress
          ? totalNodes
            ? Math.round(((completedById.get(candidate.id) ?? 0) / totalNodes) * 100)
            : 0
          : null,
      canRequest: candidate.privacy?.allowFriendRequests ?? false,
      status: friendIds.has(candidate.id)
        ? "FRIENDS"
        : sentIds.has(candidate.id)
          ? "REQUEST_SENT"
          : receivedIds.has(candidate.id)
            ? "REQUEST_RECEIVED"
            : "NOT_CONNECTED",
    })),
  });
}
