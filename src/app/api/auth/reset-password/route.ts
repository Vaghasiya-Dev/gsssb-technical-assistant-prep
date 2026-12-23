import bcrypt from "bcryptjs";
import { VerificationKind } from "@prisma/client";
import { NextResponse } from "next/server";
import { hashToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { passwordSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const parsed = passwordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password reset details." },
      { status: 400 },
    );
  }

  const now = new Date();
  const token = await db.verificationToken.findFirst({
    where: {
      tokenHash: hashToken(parsed.data.token),
      kind: VerificationKind.PASSWORD_RESET,
      usedAt: null,
      expiresAt: { gt: now },
    },
  });
  if (!token) {
    return NextResponse.json(
      { error: "This reset link is invalid or expired. Request a new one." },
      { status: 400 },
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const updated = await db.$transaction(async (transaction) => {
    const result = await transaction.verificationToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (result.count !== 1) return false;
    await transaction.user.update({
      where: { id: token.userId },
      data: { passwordHash },
    });
    await transaction.session.deleteMany({ where: { userId: token.userId } });
    return true;
  });

  if (!updated) {
    return NextResponse.json({ error: "This reset link has already been used." }, { status: 409 });
  }
  return NextResponse.json({ message: "Password updated. You can now sign in." });
}
