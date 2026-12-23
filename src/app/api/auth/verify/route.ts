import { VerificationKind } from "@prisma/client";
import { NextResponse } from "next/server";
import { createSession, hashToken } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body?.token !== "string" || body.token.length < 20) {
    return NextResponse.json({ error: "Verification link is invalid." }, { status: 400 });
  }

  const now = new Date();
  const token = await db.verificationToken.findFirst({
    where: {
      tokenHash: hashToken(body.token),
      kind: VerificationKind.EMAIL,
      usedAt: null,
      expiresAt: { gt: now },
    },
  });
  if (!token) {
    return NextResponse.json(
      { error: "This verification link is invalid or expired. Request a new one." },
      { status: 400 },
    );
  }

  const user = await db.$transaction(async (transaction) => {
    const result = await transaction.verificationToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (result.count !== 1) return null;
    return transaction.user.update({
      where: { id: token.userId },
      data: { emailVerifiedAt: now },
    });
  });

  if (!user) {
    return NextResponse.json(
      { error: "This verification link has already been used." },
      { status: 409 },
    );
  }

  await createSession(user.id);
  return NextResponse.json({ message: "Email verified.", redirectTo: "/dashboard" });
}
