import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, rosterVersions, rosters, coverageResults, conflicts } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { loadVersionEntries } from "@/services/roster-service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  if (!isValidUuid(vid)) return apiError(400, "INVALID_ID");

  const [version] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, vid));
  if (!version) return apiError(404, "Version not found");

  const [roster] = await db
    .select()
    .from(rosters)
    .where(eq(rosters.id, version.rosterId));

  const [entries, covRows, confRows] = await Promise.all([
    loadVersionEntries(vid),
    db.select().from(coverageResults).where(eq(coverageResults.versionId, vid)),
    db.select().from(conflicts).where(eq(conflicts.versionId, vid)),
  ]);

  return NextResponse.json({
    roster,
    version,
    entries,
    coverageResults: covRows,
    conflicts: confRows,
  });
}
