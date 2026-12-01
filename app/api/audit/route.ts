import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db, changeLog } from "@/db";
import { requireUser } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const rows = await db
    .select()
    .from(changeLog)
    .orderBy(desc(changeLog.at))
    .limit(100);
  return NextResponse.json({ audit: rows });
}
