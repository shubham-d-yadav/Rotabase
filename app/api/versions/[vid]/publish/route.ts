import { NextRequest, NextResponse } from "next/server";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { publishRosterVersion } from "@/services/roster-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  if (!isValidUuid(vid)) return apiError(400, "Invalid version id");

  try {
    const result = await publishRosterVersion(vid, auth.user.email);
    if (!result.published) {
      return apiError(422, "Cannot publish roster while CRITICAL conflicts remain open", {
        criticalCount: result.criticals.length,
        conflicts: result.criticals,
      });
    }
    return NextResponse.json({ published: true, versionId: vid });
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError(404, "Version not found");
    }
    return apiError(500, "Publish failed");
  }
}
