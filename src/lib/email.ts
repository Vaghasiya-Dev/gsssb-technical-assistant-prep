import nodemailer from "nodemailer";
import type { VerificationKind } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { hashToken } from "@/lib/auth";
import { db } from "@/lib/db";

const TOKEN_TTL: Record<VerificationKind, number> = {
  EMAIL: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 60 * 60 * 1000,
};

export async function createVerificationLink(
  userId: string,
  kind: VerificationKind,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  await db.$transaction([
    db.verificationToken.deleteMany({ where: { userId, kind, usedAt: null } }),
    db.verificationToken.create({
      data: {
        userId,
        kind,
        tokenHash,
        expiresAt: new Date(Date.now() + TOKEN_TTL[kind]),
      },
    }),
  ]);
  const url = new URL(
    kind === "EMAIL" ? "/verify-email" : "/reset-password",
    process.env.APP_URL ?? "http://localhost:3000",
  );
  url.searchParams.set("token", token);
  return url.toString();
}

export async function sendAccountEmail(
  to: string,
  kind: VerificationKind,
  link: string,
): Promise<void> {
  const host = process.env.SMTP_HOST;
  if (!host) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[${kind}] ${to}: ${link}`);
      return;
    }
    throw new Error("SMTP_HOST must be configured to send account emails.");
  }

  const port = Number(process.env.SMTP_PORT ?? "587");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASSWORD
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD,
          }
        : undefined,
  });
  const isVerification = kind === "EMAIL";
  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? "GSSSB Study Tracker <no-reply@localhost>",
    to,
    subject: isVerification
      ? "Verify your GSSSB Study Tracker account"
      : "Reset your GSSSB Study Tracker password",
    text: `${isVerification ? "Verify your email" : "Reset your password"} using this link: ${link}`,
  });
}
