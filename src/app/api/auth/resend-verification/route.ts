import { NextResponse } from "next/server";
import { createVerificationLink, sendAccountEmail } from "@/lib/email";
import { db } from "@/lib/db";
import { consumeAuthAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body?.identity !== "string" || body.identity.length > 254) {
    return NextResponse.json({ error: "Enter your email or username." }, { status: 400 });
  }
  if (!(await consumeAuthAttempt(body.identity))) {
    return NextResponse.json(
      { error: "Too many requests. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  const identity = body.identity.trim().toLowerCase();
  const user = await db.user.findFirst({
    where: { OR: [{ email: identity }, { username: identity }] },
  });
  if (user && !user.emailVerifiedAt) {
    const link = await createVerificationLink(user.id, "EMAIL");
    await sendAccountEmail(user.email, "EMAIL", link);
  }

  return NextResponse.json({
    message: "If the account needs verification, a new link has been sent.",
  });
}
