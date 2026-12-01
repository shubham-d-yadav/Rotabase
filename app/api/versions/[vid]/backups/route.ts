import { NextRequest, NextResponse } from "next/server";
import { apiError, requireUser } from "@/lib/api-utils";
import { getBackupCandidatesForDate } from "@/services/roster-service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  const bp = searchParams.get("bp");

  if (!date || !bp) {
    return apiError(400, "Query params date and bp are required");
  }

  try {
    const candidates = await getBackupCandidatesForDate(vid, date, bp);
    return NextResponse.json({ candidates });
  } catch {
    return apiError(404, "Version or brand-process not found");
  }
}
