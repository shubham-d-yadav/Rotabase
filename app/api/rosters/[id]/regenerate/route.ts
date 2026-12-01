import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, requireUser } from "@/lib/api-utils";
import { generateAndPersistRoster } from "@/services/roster-service";

const regenSchema = z.object({
  baseVersionId: z.string().uuid(),
  affectedEmployeeIds: z.array(z.string().uuid()).optional(),
  affectedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = regenSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid regenerate payload", parsed.error.flatten());

  const { id } = await context.params;
  try {
    const result = await generateAndPersistRoster({
      rosterId: id,
      actor: auth.user.email,
      mode: "incremental",
      baseVersionId: parsed.data.baseVersionId,
      affectedEmployeeIds: parsed.data.affectedEmployeeIds,
      affectedDates: parsed.data.affectedDates,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "ROSTER_NOT_FOUND") {
      return apiError(404, "Roster not found");
    }
    return apiError(500, "Failed to regenerate roster");
  }
}
