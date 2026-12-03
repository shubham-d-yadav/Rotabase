import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, employees, availabilityRules } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const availSchema = z.object({
  rules: z.array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      available: z.boolean(),
      validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2026-01-01"),
      validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    })
  ),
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

  const parsed = availSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid availability rules", parsed.error.flatten());

  await db.transaction(async (tx) => {
    await tx.delete(availabilityRules).where(eq(availabilityRules.employeeId, id));
    if (parsed.data.rules.length > 0) {
      await tx.insert(availabilityRules).values(
        parsed.data.rules.map((r) => ({
          id: crypto.randomUUID(),
          employeeId: id,
          weekday: r.weekday,
          available: r.available,
          validFrom: r.validFrom,
          validTo: r.validTo ?? null,
        }))
      );
    }
  });

  await markCurrentDraftNeedsRevalidation();
  await logAudit("availability_rules", id, "REPLACE", null, { count: parsed.data.rules.length }, auth.user.email);
  return NextResponse.json({ ok: true, count: parsed.data.rules.length });
}
