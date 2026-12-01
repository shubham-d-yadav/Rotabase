import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, rosters, rosterVersions } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { getOrCreateRosterShell } from "@/services/roster-service";

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const month = new URL(req.url).searchParams.get("month");
  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) return apiError(400, "Invalid month format YYYY-MM");
    const roster = await getOrCreateRosterShell(month);
    const versions = await db
      .select()
      .from(rosterVersions)
      .where(eq(rosterVersions.rosterId, roster.id))
      .orderBy(desc(rosterVersions.versionNo));
    return NextResponse.json({ roster, versions });
  }

  const all = await db.select().from(rosters);
  return NextResponse.json({ rosters: all });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const body = (await req.json().catch(() => null)) as { month?: string } | null;
  if (!body?.month || !/^\d{4}-\d{2}$/.test(body.month)) {
    return apiError(400, "Month (YYYY-MM) required");
  }
  const roster = await getOrCreateRosterShell(body.month);
  return NextResponse.json({ roster }, { status: 201 });
}
