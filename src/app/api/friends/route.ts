import { FriendRequestStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), targetId: z.string().min(1) }),
  z.object({ action: z.literal("accept"), requestId: z.string().min(1) }),
  z.object({ action: z.literal("reject"), requestId: z.string().min(1) }),
  z.object({ action: z.literal("cancel"), requestId: z.string().min(1) }),
  z.object({ action: z.literal("remove"), targetId: z.string().min(1) }),
  z.object({ action: z.literal("block"), targetId: z.string().min(1) }),
  z.object({ action: z.literal("unblock"), targetId: z.string().min(1) }),
]);

function orderedPair(first: string, second: string): [string, string] {
  return first < second ? [first, second] : [second, first];
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const [friendships, sent, received, blocked] = await Promise.all([
    db.friendship.findMany({
      where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
      include: {
        userA: { select: { id: true, username: true, fullName: true, profile: true, privacy: true } },
        userB: { select: { id: true, username: true, fullName: true, profile: true, privacy: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.friendRequest.findMany({
      where: { senderId: user.id, status: FriendRequestStatus.PENDING },
      include: { recipient: { select: { id: true, username: true, fullName: true, profile: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.friendRequest.findMany({
      where: { recipientId: user.id, status: FriendRequestStatus.PENDING },
      include: { sender: { select: { id: true, username: true, fullName: true, profile: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.userBlock.findMany({
      where: { blockerId: user.id },
      include: { blocked: { select: { id: true, username: true, fullName: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return NextResponse.json({
    friends: friendships.map((friendship) => {
      const friend = friendship.userAId === user.id ? friendship.userB : friendship.userA;
      return {
        id: friend.id,
        username: friend.username,
        fullName: friend.fullName,
        profile: friend.profile,
        privacy: friend.privacy,
        connectedAt: friendship.createdAt,
      };
    }),
    sent: sent.map((request) => ({
      id: request.id,
      user: request.recipient,
      createdAt: request.createdAt,
    })),
    received: received.map((request) => ({
      id: request.id,
      user: request.sender,
      createdAt: request.createdAt,
    })),
    blocked: blocked.map((block) => block.blocked),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid connection action." }, { status: 400 });
  }
  const action = parsed.data.action;

  if (action === "send") {
    const targetId = parsed.data.targetId;
    if (targetId === user.id) return NextResponse.json({ error: "You cannot send a request to yourself." }, { status: 400 });
    const target = await db.user.findFirst({
      where: { id: targetId, emailVerifiedAt: { not: null } },
      include: { privacy: true },
    });
    if (!target) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    if (!target.privacy?.allowFriendRequests) return NextResponse.json({ error: "This student is not accepting friend requests." }, { status: 403 });
    const [blocked, friendship, outgoing, incoming] = await Promise.all([
      db.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: user.id, blockedId: targetId },
            { blockerId: targetId, blockedId: user.id },
          ],
        },
      }),
      db.friendship.findFirst({ where: { OR: [{ userAId: user.id, userBId: targetId }, { userAId: targetId, userBId: user.id }] } }),
      db.friendRequest.findUnique({ where: { senderId_recipientId: { senderId: user.id, recipientId: targetId } } }),
      db.friendRequest.findUnique({ where: { senderId_recipientId: { senderId: targetId, recipientId: user.id } } }),
    ]);
    if (blocked) return NextResponse.json({ error: "Connection requests are unavailable between these accounts." }, { status: 403 });
    if (friendship) return NextResponse.json({ error: "You are already connected." }, { status: 409 });
    if (incoming?.status === FriendRequestStatus.PENDING) {
      return NextResponse.json({ error: "This student already sent you a request. Accept it from your Friends page." }, { status: 409 });
    }
    if (outgoing?.status === FriendRequestStatus.PENDING) return NextResponse.json({ error: "A request is already pending." }, { status: 409 });
    const created = outgoing
      ? await db.friendRequest.update({
          where: { id: outgoing.id },
          data: { status: FriendRequestStatus.PENDING },
        })
      : await db.friendRequest.create({
          data: { senderId: user.id, recipientId: targetId },
        });
    if (target.privacy?.notifyFriendRequests !== false) {
      await db.notification.create({
        data: {
          userId: targetId,
          kind: "FRIEND_REQUEST",
          title: "New friend request",
          message: `${user.fullName} sent you a connection request.`,
          href: "/friends",
        },
      });
    }
    return NextResponse.json({ request: created }, { status: 201 });
  }

  if ("requestId" in parsed.data) {
    const isRecipient = action === "accept" || action === "reject";
    const friendRequest = await db.friendRequest.findFirst({
      where: {
        id: parsed.data.requestId,
        status: FriendRequestStatus.PENDING,
        ...(isRecipient ? { recipientId: user.id } : { senderId: user.id }),
      },
    });
    if (!friendRequest) return NextResponse.json({ error: "Pending request not found." }, { status: 404 });

    if (action === "accept") {
      const [userAId, userBId] = orderedPair(friendRequest.senderId, friendRequest.recipientId);
      await db.$transaction([
        db.friendRequest.update({
          where: { id: friendRequest.id },
          data: { status: FriendRequestStatus.ACCEPTED },
        }),
        db.friendship.upsert({
          where: { userAId_userBId: { userAId, userBId } },
          create: { userAId, userBId },
          update: {},
        }),
        db.notification.create({
          data: {
            userId: friendRequest.senderId,
            kind: "FRIEND_ACCEPTED",
            title: "Friend request accepted",
            message: `${user.fullName} accepted your connection request.`,
            href: "/friends",
          },
        }),
      ]);
      return NextResponse.json({ message: "Connection accepted." });
    }

    const status = action === "reject" ? FriendRequestStatus.REJECTED : FriendRequestStatus.CANCELLED;
    await db.friendRequest.update({
      where: { id: friendRequest.id },
      data: { status },
    });
    return NextResponse.json({ message: action === "reject" ? "Request declined." : "Request cancelled." });
  }

  const targetId = parsed.data.targetId;
  if (targetId === user.id) return NextResponse.json({ error: "Invalid account." }, { status: 400 });
  const [userAId, userBId] = orderedPair(user.id, targetId);

  if (action === "remove") {
    const removed = await db.friendship.deleteMany({ where: { userAId, userBId } });
    if (!removed.count) return NextResponse.json({ error: "Friendship not found." }, { status: 404 });
    return NextResponse.json({ message: "Friend removed." });
  }
  if (action === "block") {
    const [block] = await db.$transaction([
      db.userBlock.upsert({
        where: { blockerId_blockedId: { blockerId: user.id, blockedId: targetId } },
        create: { blockerId: user.id, blockedId: targetId },
        update: {},
      }),
      db.friendship.deleteMany({ where: { userAId, userBId } }),
      db.friendRequest.updateMany({
        where: {
          status: FriendRequestStatus.PENDING,
          OR: [
            { senderId: user.id, recipientId: targetId },
            { senderId: targetId, recipientId: user.id },
          ],
        },
        data: { status: FriendRequestStatus.REJECTED },
      }),
    ]);
    return NextResponse.json({ message: "Account blocked.", blockId: block.id });
  }

  const deleted = await db.userBlock.deleteMany({
    where: { blockerId: user.id, blockedId: targetId },
  });
  if (!deleted.count) return NextResponse.json({ error: "Blocked account not found." }, { status: 404 });
  return NextResponse.json({ message: "Account unblocked." });
}
