import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const notifications = await db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json({
    notifications,
    unreadCount: notifications.filter((notification) => !notification.readAt).length,
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = z.object({
    notificationId: z.string().optional(),
    markAllRead: z.boolean().optional(),
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.notificationId && !parsed.data.markAllRead)) {
    return NextResponse.json({ error: "Choose a notification or mark all as read." }, { status: 400 });
  }
  const readAt = new Date();
  const updated = parsed.data.markAllRead
    ? await db.notification.updateMany({
        where: { userId: user.id, readAt: null },
        data: { readAt },
      })
    : await db.notification.updateMany({
        where: { id: parsed.data.notificationId, userId: user.id, readAt: null },
        data: { readAt },
      });
  return NextResponse.json({ updated: updated.count });
}
