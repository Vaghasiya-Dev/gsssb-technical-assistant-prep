import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createVerificationLink, sendAccountEmail } from "@/lib/email";
import { db } from "@/lib/db";
import { consumeAuthAttempt } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const parsed = registerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
      { status: 400 },
    );
  }

  const input = parsed.data;
  if (!(await consumeAuthAttempt(input.email))) {
    return NextResponse.json(
      { error: "Too many account attempts. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  let user;
  try {
    user = await db.user.create({
      data: {
        email: input.email.toLowerCase(),
        username: input.username.toLowerCase(),
        fullName: input.fullName,
        passwordHash: await bcrypt.hash(input.password, 12),
        profile: { create: {} },
        privacy: { create: {} },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "That email or username is already registered." },
        { status: 409 },
      );
    }
    throw error;
  }

  try {
    const link = await createVerificationLink(user.id, "EMAIL");
    await sendAccountEmail(user.email, "EMAIL", link);
  } catch (error) {
    console.error("Could not send account verification email.", error);
    return NextResponse.json(
      {
        error:
          "Your account was created, but the verification email could not be sent. Check SMTP settings or ask the administrator to resend it.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { message: "Account created. Follow the verification link sent to your email." },
    { status: 201 },
  );
}
