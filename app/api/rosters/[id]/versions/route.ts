import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, rosterVersions } from "@/db";
import { requireUser } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;

  const versions = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.rosterId, id))
    .orderBy(desc(rosterVersions.versionNo));

  return NextResponse.json({ versions });
}
