import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hashToken } from "@/lib/auth";
import { db } from "@/lib/db";

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128),
  confirmPassword: z.string().min(10).max(128),
}).refine((value) => value.newPassword === value.confirmPassword, {
  message: "New passwords do not match.",
  path: ["confirmPassword"],
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = passwordChangeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid password update." }, { status: 400 });
  if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
  }
  const token = (await cookies()).get("gsssb_session")?.value;
  if (!token) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await db.$transaction(async (transaction) => {
    await transaction.user.update({ where: { id: user.id }, data: { passwordHash } });
    await transaction.session.deleteMany({
      where: { userId: user.id, tokenHash: { not: hashToken(token) } },
    });
  });
  return NextResponse.json({ message: "Password changed. Sign in again on your other devices." });
}
