import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, rosterVersions, rosters } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const [roster] = await db.select({ id: rosters.id }).from(rosters).where(eq(rosters.id, id));
  if (!roster) return apiError(404, "Roster not found");

  const versions = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.rosterId, id))
    .orderBy(desc(rosterVersions.versionNo));

  return NextResponse.json({ versions });
}
