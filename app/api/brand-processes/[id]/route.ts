import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, brandProcesses } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const patchBpSchema = z.object({
  calendarMode: z
    .enum(["ALL_365", "DAILY_EXCEPT_HOLIDAYS", "EXCEPT_SUNDAYS_AND_HOLIDAYS"])
    .optional(),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  shiftGroupId: z.string().min(1).optional(),
  defaultMinStaff: z.number().int().min(1).max(20).optional(),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const parsed = patchBpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid brand-process payload", parsed.error.flatten());

  const [before] = await db.select().from(brandProcesses).where(eq(brandProcesses.id, id));
  if (!before) return apiError(404, "Brand-process not found");

  const [updated] = await db
    .update(brandProcesses)
    .set(parsed.data)
    .where(eq(brandProcesses.id, id))
    .returning();
  await markCurrentDraftNeedsRevalidation();
  await logAudit("brand_process", id, "UPDATE", before, updated, auth.user.email);
  return NextResponse.json({ brandProcess: updated });
}
