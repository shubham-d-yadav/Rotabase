import { NextRequest, NextResponse } from "next/server";
import { apiError, requireUser } from "@/lib/api-utils";
import { revalidateVersion } from "@/services/roster-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;

  try {
    const val = await revalidateVersion(vid);
    return NextResponse.json(val);
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError(404, "Version not found");
    }
    return apiError(500, "Validation failed");
  }
}
