import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, conflicts } from "@/db";
import { requireUser } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  const { searchParams } = new URL(req.url);
  const severity = searchParams.get("severity");
  const status = searchParams.get("status");
  const category = searchParams.get("category");

  let rows = await db.select().from(conflicts).where(eq(conflicts.versionId, vid));
  if (severity) rows = rows.filter((r) => r.severity === severity);
  if (status) rows = rows.filter((r) => r.status === status);
  if (category) rows = rows.filter((r) => r.category === category);

  const order = { CRITICAL: 0, WARNING: 1, SOFT: 2, INFO: 3 };
  rows.sort((a, b) => order[a.severity] - order[b.severity]);
  return NextResponse.json({ conflicts: rows });
}
