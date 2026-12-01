import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, requireUser } from "@/lib/api-utils";
import { runImpactAnalysis } from "@/services/roster-service";

const impactSchema = z.object({
  versionId: z.string().uuid(),
  type: z.enum(["leave", "unavailability", "calendar_change", "assignment_removal"]),
  employeeId: z.string().uuid().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  brandProcessId: z.string().uuid().optional(),
  description: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = impactSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid impact payload", parsed.error.flatten());

  try {
    const report = await runImpactAnalysis(parsed.data.versionId, parsed.data);
    return NextResponse.json({ report });
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError(404, "Version not found");
    }
    return apiError(500, "Impact analysis failed");
  }
}
