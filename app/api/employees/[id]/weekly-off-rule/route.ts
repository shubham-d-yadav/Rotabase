import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, employees, weeklyOffRules } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const woRuleSchema = z.object({
  mode: z.enum(["FIXED", "ROTATING", "FLEXIBLE"]),
  fixedWeekday: z.number().int().min(0).max(6).nullable().optional(),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).default([]),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const [emp] = await db.select().from(employees).where(eq(employees.id, id));
  if (!emp) return apiError(404, "Employee not found");

  const parsed = woRuleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid weekly-off rule", parsed.error.flatten());

  const [existing] = await db
    .select()
    .from(weeklyOffRules)
    .where(eq(weeklyOffRules.employeeId, id));

  let saved;
  if (existing) {
    [saved] = await db
      .update(weeklyOffRules)
      .set({
        mode: parsed.data.mode,
        fixedWeekday: parsed.data.fixedWeekday ?? null,
        preferredWeekdays: parsed.data.preferredWeekdays,
      })
      .where(eq(weeklyOffRules.id, existing.id))
      .returning();
  } else {
    [saved] = await db
      .insert(weeklyOffRules)
      .values({
        id: crypto.randomUUID(),
        employeeId: id,
        mode: parsed.data.mode,
        fixedWeekday: parsed.data.fixedWeekday ?? null,
        preferredWeekdays: parsed.data.preferredWeekdays,
      })
      .returning();
  }

  await markCurrentDraftNeedsRevalidation();
  await logAudit("weekly_off_rule", saved.id, "UPSERT", existing ?? null, saved, auth.user.email);
  return NextResponse.json({ weeklyOffRule: saved });
}
