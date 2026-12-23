import { ChallengeMetric, ChallengeStatus, TargetStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { addDateDays, appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

const createSchema = z.object({
  action: z.literal("create"),
  title: z.string().trim().min(3).max(200),
  description: z.string().max(500).optional(),
  metric: z.nativeEnum(ChallengeMetric),
  targetValue: z.number().int().min(1).max(100000),
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  friendIds: z.array(z.string().min(1)).max(20).default([]),
});
const progressVisibleStatuses: ChallengeStatus[] = [
  ChallengeStatus.ACTIVE,
  ChallengeStatus.COMPLETED,
];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const participants = await db.challengeParticipant.findMany({
    where: { userId: user.id },
    include: {
      challenge: {
        include: {
          creator: { select: { id: true, username: true, fullName: true } },
          participants: {
            include: { user: { select: { id: true, username: true, fullName: true } } },
            orderBy: { joinedAt: "asc" },
          },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  const results = [];
  for (const participation of participants) {
    const challenge = participation.challenge;
    const canViewProgress = progressVisibleStatuses.includes(
      participation.status,
    );
    const progressParticipants = canViewProgress
      ? challenge.participants.filter(
          (item) =>
            item.userId === user.id ||
            progressVisibleStatuses.includes(item.status),
        )
      : [];
    const peerIds = progressParticipants
      .map((item) => item.userId)
      .filter((id) => id !== user.id);
    const [friendships, blocks] = peerIds.length
      ? await Promise.all([
          db.friendship.findMany({
            where: {
              OR: [
                { userAId: user.id, userBId: { in: peerIds } },
                { userAId: { in: peerIds }, userBId: user.id },
              ],
            },
            select: { userAId: true, userBId: true },
          }),
          db.userBlock.findMany({
            where: {
              OR: [
                { blockerId: user.id, blockedId: { in: peerIds } },
                { blockerId: { in: peerIds }, blockedId: user.id },
              ],
            },
            select: { blockerId: true, blockedId: true },
          }),
        ])
      : [[], []];
    const connectedIds = new Set(
      friendships.map((item) =>
        item.userAId === user.id ? item.userBId : item.userAId,
      ),
    );
    const blockedIds = new Set(
      blocks.map((item) =>
        item.blockerId === user.id ? item.blockedId : item.blockerId,
      ),
    );
    const visibleParticipants = progressParticipants.filter(
      (item) =>
        item.userId === user.id ||
        (connectedIds.has(item.userId) && !blockedIds.has(item.userId)),
    );
    const values = await Promise.all(
      visibleParticipants.map(async (participant) => ({
        userId: participant.userId,
        username: participant.user.username,
        fullName: participant.user.fullName,
        status: participant.status,
        currentValue: await calculateChallengeValue(
          participant.userId,
          challenge.metric,
          challenge.startsAt,
          challenge.endsAt,
        ),
      })),
    );
    const completed = values.find((item) => item.userId === user.id)?.currentValue ?? 0;
    results.push({
      id: challenge.id,
      title: challenge.title,
      description: challenge.description,
      metric: challenge.metric,
      targetValue: challenge.targetValue,
      startsAt: challenge.startsAt.toISOString().slice(0, 10),
      endsAt: challenge.endsAt.toISOString().slice(0, 10),
      participationStatus:
        canViewProgress &&
        completed >= challenge.targetValue &&
        participation.status !== ChallengeStatus.DECLINED
          ? ChallengeStatus.COMPLETED
          : participation.status,
      currentValue: canViewProgress ? completed : 0,
      creator: challenge.creator,
      leaderboard: values
        .map((item) => ({
          userId: item.userId,
          username: item.username,
          fullName: item.fullName,
          status:
            item.currentValue >= challenge.targetValue &&
            progressVisibleStatuses.includes(item.status)
              ? ChallengeStatus.COMPLETED
              : item.status,
          value: item.currentValue,
        }))
        .sort((a, b) => b.value - a.value),
    });
  }
  return NextResponse.json({ challenges: results });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (body?.action === "respond") {
    const response = z.object({
      action: z.literal("respond"),
      challengeId: z.string().min(1),
      accept: z.boolean(),
    }).safeParse(body);
    if (!response.success) return NextResponse.json({ error: "Invalid challenge response." }, { status: 400 });
    const participant = await db.challengeParticipant.findFirst({
      where: { challengeId: response.data.challengeId, userId: user.id, status: ChallengeStatus.INVITED },
    });
    if (!participant) return NextResponse.json({ error: "Challenge invitation not found." }, { status: 404 });
    const updated = await db.challengeParticipant.update({
      where: { id: participant.id },
      data: { status: response.data.accept ? ChallengeStatus.ACTIVE : ChallengeStatus.DECLINED },
    });
    return NextResponse.json({ participant: updated });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid challenge." }, { status: 400 });
  }
  const input = parsed.data;
  const todayKey = appDateKey();
  if (input.startsAt < todayKey || input.endsAt < input.startsAt) {
    return NextResponse.json({ error: "Choose a start date today or later and an end date on or after it." }, { status: 400 });
  }
  const duration = Math.ceil(
    (dateFromKey(input.endsAt).getTime() - dateFromKey(input.startsAt).getTime()) / 86_400_000,
  ) + 1;
  if (duration > 90) return NextResponse.json({ error: "Challenges can run for up to 90 days." }, { status: 400 });
  const friendIds = [...new Set(input.friendIds)].filter((id) => id !== user.id);
  if (friendIds.length) {
    const connections = await db.friendship.findMany({
      where: {
        OR: [
          { userAId: user.id, userBId: { in: friendIds } },
          { userAId: { in: friendIds }, userBId: user.id },
        ],
      },
      select: { userAId: true, userBId: true },
    });
    const acceptedIds = new Set(connections.map((row) => row.userAId === user.id ? row.userBId : row.userAId));
    if (friendIds.some((id) => !acceptedIds.has(id))) {
      return NextResponse.json({ error: "Challenges can only be shared with accepted friends." }, { status: 403 });
    }
  }

  const challenge = await db.studyChallenge.create({
    data: {
      creatorId: user.id,
      title: input.title,
      description: input.description,
      metric: input.metric,
      targetValue: input.targetValue,
      startsAt: dateFromKey(input.startsAt),
      endsAt: dateFromKey(input.endsAt),
      participants: {
        create: [
          { userId: user.id, status: ChallengeStatus.ACTIVE },
          ...friendIds.map((friendId) => ({ userId: friendId, status: ChallengeStatus.INVITED })),
        ],
      },
    },
    include: { participants: { select: { userId: true } } },
  });
  const invitees = await db.user.findMany({
    where: { id: { in: friendIds } },
    select: { id: true, privacy: { select: { notifyChallengeInvites: true } } },
  });
  await db.notification.createMany({
    data: invitees
      .filter((friend) => friend.privacy?.notifyChallengeInvites !== false)
      .map((friend) => ({
        userId: friend.id,
        kind: "CHALLENGE_INVITE",
        title: "Study challenge invitation",
        message: `${user.fullName} invited you to "${challenge.title}".`,
        href: "/challenges",
      })),
  });
  return NextResponse.json({ challenge }, { status: 201 });
}

async function calculateChallengeValue(
  userId: string,
  metric: ChallengeMetric,
  startsAt: Date,
  endsAt: Date,
): Promise<number> {
  const endExclusive = addDateDays(endsAt, 1);
  switch (metric) {
    case ChallengeMetric.STUDY_MINUTES: {
      const result = await db.studySession.aggregate({
        where: { userId, endedAt: { not: null }, startedAt: { gte: startsAt, lt: endExclusive } },
        _sum: { durationSeconds: true },
      });
      return Math.floor((result._sum.durationSeconds ?? 0) / 60);
    }
    case ChallengeMetric.COMPLETED_SUBTOPICS:
      return db.userTopicProgress.count({
        where: {
          userId,
          status: "COMPLETED",
          completedAt: { gte: startsAt, lt: endExclusive },
          node: { type: "SUBTOPIC" },
        },
      });
    case ChallengeMetric.STUDY_DAYS:
      return db.attendance.count({
        where: {
          userId,
          date: { gte: startsAt, lt: endExclusive },
          status: { in: ["PRESENT", "PARTIAL"] },
        },
      });
    case ChallengeMetric.REVISIONS:
      return db.revision.count({
        where: { userId, status: "COMPLETED", completedAt: { gte: startsAt, lt: endExclusive } },
      });
    case ChallengeMetric.TARGETS: {
      const [roadmap, custom] = await Promise.all([
        db.userDailyPlan.count({
          where: { userId, dayDate: { gte: startsAt, lt: endExclusive }, status: TargetStatus.COMPLETED },
        }),
        db.userCustomTarget.count({
          where: { userId, scheduledDate: { gte: startsAt, lt: endExclusive }, status: TargetStatus.COMPLETED },
        }),
      ]);
      return roadmap + custom;
    }
  }
}
