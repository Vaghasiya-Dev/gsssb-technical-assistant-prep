import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { clearAuthAttempts, consumeAuthAttempt } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login details." },
      { status: 400 },
    );
  }

  const identity = parsed.data.identity.toLowerCase();
  if (!(await consumeAuthAttempt(identity))) {
    return NextResponse.json(
      { error: "Too many login attempts. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  const user = await db.user.findFirst({
    where: {
      OR: [{ email: identity }, { username: identity }],
    },
  });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return NextResponse.json(
      { error: "The username/email or password is incorrect." },
      { status: 401 },
    );
  }
  if (!user.emailVerifiedAt) {
    return NextResponse.json(
      {
        error: "Verify your email before signing in.",
        code: "EMAIL_UNVERIFIED",
      },
      { status: 403 },
    );
  }

  await clearAuthAttempts(identity);
  await createSession(user.id, parsed.data.rememberMe);
  return NextResponse.json({ message: "Signed in.", redirectTo: "/dashboard" });
}
