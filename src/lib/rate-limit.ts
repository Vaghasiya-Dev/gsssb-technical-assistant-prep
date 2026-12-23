import { createHash } from "node:crypto";
import { db } from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export async function consumeAuthAttempt(identity: string): Promise<boolean> {
  const key = createHash("sha256")
    .update(identity.trim().toLowerCase())
    .digest("hex");
  const resetAt = new Date(Date.now() + WINDOW_MS);
  const rows = await db.$queryRaw<Array<{ attempts: number; resetAt: Date }>>`
    INSERT INTO "RateLimitBucket" ("key", "attempts", "resetAt", "updatedAt")
    VALUES (${key}, 1, ${resetAt}, NOW())
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE
        WHEN "RateLimitBucket"."resetAt" <= NOW() THEN 1
        ELSE "RateLimitBucket"."attempts" + 1
      END,
      "resetAt" = CASE
        WHEN "RateLimitBucket"."resetAt" <= NOW() THEN EXCLUDED."resetAt"
        ELSE "RateLimitBucket"."resetAt"
      END,
      "updatedAt" = NOW()
    RETURNING "attempts", "resetAt"
  `;
  return (rows[0]?.attempts ?? MAX_ATTEMPTS) <= MAX_ATTEMPTS;
}

export async function clearAuthAttempts(identity: string): Promise<void> {
  const key = createHash("sha256")
    .update(identity.trim().toLowerCase())
    .digest("hex");
  await db.rateLimitBucket.deleteMany({ where: { key } });
}
