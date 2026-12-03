import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, brandProcesses, operatingDayRules } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const dayRuleSchema = z.object({
  ruleType: z.enum(["weekday", "date", "range"]),
  weekday: z.number().int().min(0).max(6).nullable().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  isOperating: z.boolean(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const [bp] = await db.select().from(brandProcesses).where(eq(brandProcesses.id, id));
  if (!bp) return apiError(404, "Brand-process not found");

  const parsed = dayRuleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid day rule payload", parsed.error.flatten());

  const [created] = await db
    .insert(operatingDayRules)
    .values({
      id: crypto.randomUUID(),
      brandProcessId: id,
      ruleType: parsed.data.ruleType,
      weekday: parsed.data.weekday ?? null,
      dateFrom: parsed.data.dateFrom ?? null,
      dateTo: parsed.data.dateTo ?? null,
      isOperating: parsed.data.isOperating,
    })
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("operating_day_rule", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ dayRule: created }, { status: 201 });
}
