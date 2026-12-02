import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, rosters, rosterVersions } from "@/db";
import { apiError, isValidMonth, requireUser } from "@/lib/api-utils";
import { getOrCreateRosterShell } from "@/services/roster-service";

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const month = new URL(req.url).searchParams.get("month");
  if (month) {
    if (!isValidMonth(month)) return apiError(400, "Invalid month format YYYY-MM");
    let roster;
    if (auth.user.role === "manager") {
      roster = await getOrCreateRosterShell(month);
    } else {
      const [existing] = await db.select().from(rosters).where(eq(rosters.month, month));
      if (!existing) {
        return NextResponse.json({ roster: null, versions: [] });
      }
      roster = existing;
    }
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
  if (!isValidMonth(body?.month)) {
    return apiError(400, "Month (YYYY-MM) required");
  }
  const roster = await getOrCreateRosterShell(body.month);
  return NextResponse.json({ roster }, { status: 201 });
}
