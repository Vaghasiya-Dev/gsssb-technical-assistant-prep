import { AttendanceStatus, ProgressStatus, SyllabusNodeType } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const friendId = new URL(request.url).searchParams.get("userId");
  if (!friendId || friendId === user.id) return NextResponse.json({ error: "Choose a friend to compare." }, { status: 400 });

  const [friend, friendship, blocked] = await Promise.all([
    db.user.findUnique({
      where: { id: friendId },
      select: { id: true, username: true, fullName: true, profile: true, privacy: true },
    }),
    db.friendship.findFirst({
      where: { OR: [{ userAId: user.id, userBId: friendId }, { userAId: friendId, userBId: user.id }] },
    }),
    db.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: user.id, blockedId: friendId },
          { blockerId: friendId, blockedId: user.id },
        ],
      },
    }),
  ]);
  if (!friend || blocked) return NextResponse.json({ error: "This profile is not available." }, { status: 404 });
  if (!friendship && !friend.privacy?.profilePublic) {
    return NextResponse.json({ error: "This profile is private." }, { status: 403 });
  }
  const isFriend = Boolean(friendship);
  const settings = friend.privacy;
  const canSeeAttendance = isFriend && settings?.showAttendance;
  const canSeeHours = isFriend && settings?.showStudyHours;
  const canSeeSyllabus = settings?.profilePublic
    ? settings.showSyllabusProgress
    : isFriend && settings?.showSyllabusProgress;
  const canSeeMocks = isFriend && settings?.showMockResults;

  const [totalNodes, progress, attendance, sessions, mocks, revisions] = await Promise.all([
    db.syllabusNode.count({
      where: { type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
    }),
    canSeeSyllabus
      ? db.userTopicProgress.findMany({
          where: { userId: friendId, status: ProgressStatus.COMPLETED },
          select: { node: { select: { part: true } } },
        })
      : Promise.resolve([]),
    canSeeAttendance
      ? db.attendance.findMany({
          where: { userId: friendId, date: { lte: dateFromKey(appDateKey()) } },
          orderBy: { date: "desc" },
          take: 120,
          select: { date: true, status: true },
        })
      : Promise.resolve([]),
    canSeeHours
      ? db.studySession.aggregate({
          where: { userId: friendId, endedAt: { not: null } },
          _sum: { durationSeconds: true },
        })
      : Promise.resolve({ _sum: { durationSeconds: null } }),
    canSeeMocks
      ? db.mockTest.aggregate({ where: { userId: friendId }, _avg: { totalScore: true }, _count: { _all: true } })
      : Promise.resolve({ _avg: { totalScore: null }, _count: { _all: 0 } }),
    isFriend
      ? db.revision.count({ where: { userId: friendId, status: "COMPLETED" } })
      : Promise.resolve(0),
  ]);

  const countedAttendance = attendance.filter((record) => record.status !== AttendanceStatus.HOLIDAY);
  const present = countedAttendance.filter((record) => record.status === AttendanceStatus.PRESENT).length;
  const completedA = progress.filter((record) => record.node.part === "PART_A").length;
  const completedB = progress.filter((record) => record.node.part === "PART_B").length;
  const partATotal = await db.syllabusNode.count({
    where: { part: "PART_A", type: { in: [SyllabusNodeType.TOPIC, SyllabusNodeType.SUBTOPIC, SyllabusNodeType.DETAIL] } },
  });
  const partBTotal = totalNodes - partATotal;

  return NextResponse.json({
    profile: {
      id: friend.id,
      username: friend.username,
      fullName: friend.fullName,
      bio: friend.profile?.bio ?? null,
    },
    shared: {
      syllabus: canSeeSyllabus ? {
        total: totalNodes,
        completed: progress.length,
        percent: totalNodes ? Math.round((progress.length / totalNodes) * 100) : 0,
        partA: { completed: completedA, total: partATotal },
        partB: { completed: completedB, total: partBTotal },
      } : null,
      attendance: canSeeAttendance ? {
        present,
        partial: countedAttendance.filter((record) => record.status === AttendanceStatus.PARTIAL).length,
        absent: countedAttendance.filter((record) => record.status === AttendanceStatus.ABSENT).length,
        percent: countedAttendance.length ? Math.round((present / countedAttendance.length) * 100) : 0,
        days: attendance.map((record) => ({
          date: record.date.toISOString().slice(0, 10),
          status: record.status,
        })),
      } : null,
      studyHours: canSeeHours ? Math.round(((sessions._sum.durationSeconds ?? 0) / 3600) * 10) / 10 : null,
      mockTests: canSeeMocks ? {
        count: mocks._count._all,
        average: Math.round((mocks._avg.totalScore ?? 0) * 10) / 10,
      } : null,
      completedRevisions: isFriend ? revisions : null,
    },
  });
}
