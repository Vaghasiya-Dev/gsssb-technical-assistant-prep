import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

const mockTestSchema = z.object({
  name: z.string().trim().min(2).max(200),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  testType: z.string().max(40).default("FULL"),
  totalQuestions: z.number().int().min(1).max(210),
  correctAnswers: z.number().int().min(0).max(210),
  incorrectAnswers: z.number().int().min(0).max(210),
  unattempted: z.number().int().min(0).max(210),
  partAScore: z.number().min(0).max(90),
  partBScore: z.number().min(0).max(120),
  timeTakenMinutes: z.number().int().min(1).max(1440).optional(),
  weakTopics: z.array(z.string().max(200)).max(30).default([]),
  notes: z.string().max(5000).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const tests = await db.mockTest.findMany({
    where: { userId: user.id },
    orderBy: { testDate: "desc" },
  });
  const average = tests.length
    ? tests.reduce((sum, test) => sum + test.totalScore, 0) / tests.length
    : 0;
  return NextResponse.json({
    tests,
    average: Math.round(average * 10) / 10,
    best: tests.length ? Math.max(...tests.map((test) => test.totalScore)) : 0,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = mockTestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid mock test." }, { status: 400 });
  }
  const input = parsed.data;
  if (input.correctAnswers + input.incorrectAnswers + input.unattempted !== input.totalQuestions) {
    return NextResponse.json({ error: "Correct, incorrect, and unattempted questions must add up to the test total." }, { status: 400 });
  }
  if (input.totalQuestions > 90 + 120) {
    return NextResponse.json({ error: "The supplied exam contains at most 210 questions." }, { status: 400 });
  }
  const totalScore = input.partAScore + input.partBScore;
  const test = await db.mockTest.create({
    data: {
      userId: user.id,
      ...input,
      testDate: new Date(`${input.testDate}T00:00:00.000Z`),
      totalScore,
      weakTopics: input.weakTopics,
    },
  });
  await db.userActivity.create({
    data: {
      userId: user.id,
      kind: "MOCK_TEST_COMPLETED",
      message: `Recorded "${test.name}" with a score of ${test.totalScore}/210.`,
    },
  });
  return NextResponse.json({ test }, { status: 201 });
}
