import { AttendanceStatus, TargetStatus } from "@prisma/client";
import { appDateKey, dateFromKey } from "@/lib/dates";
import { db } from "@/lib/db";

export async function syncAttendanceForDate(userId: string, dateKey: string) {
  const date = dateFromKey(dateKey);
  const todayKey = appDateKey();
  if (dateKey > todayKey) return;

  const [roadmapDay, userPlan, customTargets, existing, studySessions] = await Promise.all([
    db.roadmapDay.findUnique({ where: { date }, select: { date: true } }),
    db.userDailyPlan.findUnique({
      where: { userId_dayDate: { userId, dayDate: date } },
      select: { status: true },
    }),
    db.userCustomTarget.findMany({
      where: { userId, scheduledDate: date },
      select: { status: true },
    }),
    db.attendance.findUnique({
      where: { userId_date: { userId, date } },
      select: { status: true },
    }),
    db.studySession.count({
      where: {
        userId,
        startedAt: { gte: date, lt: new Date(date.getTime() + 86_400_000) },
        durationSeconds: { gt: 0 },
      },
    }),
  ]);
  if (existing?.status === AttendanceStatus.HOLIDAY) return;

  const statuses: TargetStatus[] = [];
  if (roadmapDay) statuses.push(userPlan?.status ?? TargetStatus.PENDING);
  statuses.push(...customTargets.map((target) => target.status));
  if (!statuses.length && studySessions === 0) return;

  const completed = statuses.filter((status) => status === TargetStatus.COMPLETED).length;
  const status =
    statuses.length === 0
      ? studySessions > 0
        ? AttendanceStatus.PRESENT
        : null
      : completed === statuses.length
        ? AttendanceStatus.PRESENT
        : completed > 0 || studySessions > 0
          ? AttendanceStatus.PARTIAL
          : dateKey < todayKey
            ? AttendanceStatus.ABSENT
            : null;
  if (!status) return;

  await db.attendance.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date, status },
    update: { status },
  });
}
