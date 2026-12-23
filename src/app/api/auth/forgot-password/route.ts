import { NextResponse } from "next/server";
import { createVerificationLink, sendAccountEmail } from "@/lib/email";
import { db } from "@/lib/db";
import { consumeAuthAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (
    typeof body?.email !== "string" ||
    body.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
  ) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!(await consumeAuthAttempt(body.email))) {
    return NextResponse.json(
      { error: "Too many requests. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  const user = await db.user.findUnique({
    where: { email: body.email.trim().toLowerCase() },
  });
  if (user?.emailVerifiedAt) {
    const link = await createVerificationLink(user.id, "PASSWORD_RESET");
    try {
      await sendAccountEmail(user.email, "PASSWORD_RESET", link);
    } catch (error) {
      console.error("Could not send password reset email.", error);
      return NextResponse.json(
        { error: "Password reset email could not be sent. Try again later." },
        { status: 503 },
      );
    }
  }

  return NextResponse.json({
    message: "If that verified account exists, password reset instructions have been sent.",
  });
}
