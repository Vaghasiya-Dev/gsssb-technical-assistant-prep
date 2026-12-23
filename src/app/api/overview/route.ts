import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardMetrics } from "@/lib/metrics";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  return NextResponse.json(await getDashboardMetrics(user.id));
}
