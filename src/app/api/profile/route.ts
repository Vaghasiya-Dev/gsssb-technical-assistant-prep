import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { destroySession, getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getDashboardMetrics } from "@/lib/metrics";

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  bio: z.string().max(500).nullable().optional(),
  preparationGoal: z.string().max(500).nullable().optional(),
  avatarUrl: z.string().url().max(2048).nullable().optional(),
  profilePublic: z.boolean().optional(),
  showAttendance: z.boolean().optional(),
  showStudyHours: z.boolean().optional(),
  showSyllabusProgress: z.boolean().optional(),
  showMockResults: z.boolean().optional(),
  showAchievements: z.boolean().optional(),
  showActivityFeed: z.boolean().optional(),
  allowFriendRequests: z.boolean().optional(),
  allowMotivationalNotes: z.boolean().optional(),
  notifyFriendRequests: z.boolean().optional(),
  notifyAchievements: z.boolean().optional(),
  notifyChallengeInvites: z.boolean().optional(),
  notifyDailyTargets: z.boolean().optional(),
  notifyOverdueRevisions: z.boolean().optional(),
  notifyMotivational: z.boolean().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const [record, metrics] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { profile: true, privacy: true },
    }),
    getDashboardMetrics(user.id),
  ]);
  return NextResponse.json({
    user: {
      id: record.id,
      fullName: record.fullName,
      username: record.username,
      email: record.email,
      emailVerifiedAt: record.emailVerifiedAt,
      createdAt: record.createdAt,
    },
    profile: record.profile,
    privacy: record.privacy,
    stats: {
      totalStudyHours: metrics.study.totalHours,
      attendancePercent: metrics.attendance.percent,
      syllabusPercent: metrics.syllabus.percent,
      partA: metrics.syllabus.partA,
      partB: metrics.syllabus.partB,
      currentStreak: metrics.streak.current,
      longestStreak: metrics.streak.longest,
      mockAverage: metrics.mockTests.average,
      achievements: await db.userAchievement.findMany({
        where: { userId: user.id },
        orderBy: { earnedAt: "desc" },
      }),
    },
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid profile update." }, { status: 400 });
  }
  const input = parsed.data;
  if (input.avatarUrl && new URL(input.avatarUrl).protocol !== "https:") {
    return NextResponse.json({ error: "Profile image URLs must use HTTPS." }, { status: 400 });
  }
  const profileData = {
    ...(input.bio !== undefined ? { bio: input.bio } : {}),
    ...(input.preparationGoal !== undefined ? { preparationGoal: input.preparationGoal } : {}),
    ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
    ...(input.profilePublic !== undefined ? { visibility: input.profilePublic ? "PUBLIC" : "FRIENDS" } : {}),
  };
  const privacyData = {
    ...(input.profilePublic !== undefined ? { profilePublic: input.profilePublic } : {}),
    ...(input.showAttendance !== undefined ? { showAttendance: input.showAttendance } : {}),
    ...(input.showStudyHours !== undefined ? { showStudyHours: input.showStudyHours } : {}),
    ...(input.showSyllabusProgress !== undefined ? { showSyllabusProgress: input.showSyllabusProgress } : {}),
    ...(input.showMockResults !== undefined ? { showMockResults: input.showMockResults } : {}),
    ...(input.showAchievements !== undefined ? { showAchievements: input.showAchievements } : {}),
    ...(input.showActivityFeed !== undefined ? { showActivityFeed: input.showActivityFeed } : {}),
    ...(input.allowFriendRequests !== undefined ? { allowFriendRequests: input.allowFriendRequests } : {}),
    ...(input.allowMotivationalNotes !== undefined ? { allowMotivationalNotes: input.allowMotivationalNotes } : {}),
    ...(input.notifyFriendRequests !== undefined ? { notifyFriendRequests: input.notifyFriendRequests } : {}),
    ...(input.notifyAchievements !== undefined ? { notifyAchievements: input.notifyAchievements } : {}),
    ...(input.notifyChallengeInvites !== undefined ? { notifyChallengeInvites: input.notifyChallengeInvites } : {}),
    ...(input.notifyDailyTargets !== undefined ? { notifyDailyTargets: input.notifyDailyTargets } : {}),
    ...(input.notifyOverdueRevisions !== undefined ? { notifyOverdueRevisions: input.notifyOverdueRevisions } : {}),
    ...(input.notifyMotivational !== undefined ? { notifyMotivational: input.notifyMotivational } : {}),
  };
  await db.$transaction([
    ...(input.fullName
      ? [db.user.update({ where: { id: user.id }, data: { fullName: input.fullName } })]
      : []),
    db.userProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...profileData },
      update: profileData,
    }),
    db.userPrivacySettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...privacyData },
      update: privacyData,
    }),
  ]);
  return NextResponse.json({ message: "Profile and privacy settings saved." });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.password !== "string" || body.password.length > 128) {
    return NextResponse.json({ error: "Enter your password to delete the account." }, { status: 400 });
  }
  const valid = await bcrypt.compare(body.password, user.passwordHash);
  if (!valid) return NextResponse.json({ error: "Password is incorrect." }, { status: 401 });
  await destroySession();
  await db.user.delete({ where: { id: user.id } });
  return NextResponse.json({ message: "Account deleted.", redirectTo: "/" });
}
