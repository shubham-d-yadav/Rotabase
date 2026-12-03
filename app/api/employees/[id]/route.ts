import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, employees, assignments, weeklyOffRules } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const patchEmpSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  podId: z.string().uuid().optional(),
  status: z.enum(["active", "inactive"]).optional(),
  weeklyOffPerWeek: z.number().int().min(0).max(3).optional(),
  maxConsecutiveDays: z.number().int().min(1).max(14).optional(),
  worksAsLead: z.boolean().optional(),
  leftOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const [emp] = await db.select().from(employees).where(eq(employees.id, id));
  if (!emp) return apiError(404, "Employee not found");

  const empAsgs = await db
    .select()
    .from(assignments)
    .where(eq(assignments.employeeId, id));
  const [woRule] = await db
    .select()
    .from(weeklyOffRules)
    .where(eq(weeklyOffRules.employeeId, id));

  return NextResponse.json({ employee: emp, assignments: empAsgs, weeklyOffRule: woRule ?? null });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const parsed = patchEmpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid payload", parsed.error.flatten());

  const [before] = await db.select().from(employees).where(eq(employees.id, id));
  if (!before) return apiError(404, "Employee not found");

  const [updated] = await db
    .update(employees)
    .set(parsed.data)
    .where(eq(employees.id, id))
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("employee", id, "UPDATE", before, updated, auth.user.email);
  return NextResponse.json({ employee: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const [before] = await db.select().from(employees).where(eq(employees.id, id));
  if (!before) return apiError(404, "Employee not found");

  const today = new Date().toISOString().slice(0, 10);
  const [updated] = await db
    .update(employees)
    .set({ status: "inactive", leftOn: today })
    .where(eq(employees.id, id))
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("employee", id, "DEACTIVATE", before, updated, auth.user.email);
  return NextResponse.json({ employee: updated });
}
