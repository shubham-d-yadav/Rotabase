import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, assignments, employees, brandProcesses } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const createAsgSchema = z.object({
  employeeId: z.string().uuid(),
  brandProcessId: z.string().uuid(),
  role: z.enum(["PRIMARY", "SHARED", "BACKUP"]),
  loadUnits: z.number().min(0.05).max(1.0),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2026-01-01"),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const rows = await db.select().from(assignments);
  return NextResponse.json({ assignments: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createAsgSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid assignment payload", parsed.error.flatten());

  const [emp] = await db.select().from(employees).where(eq(employees.id, parsed.data.employeeId));
  if (!emp) return apiError(422, "Employee not found");
  const [bp] = await db
    .select()
    .from(brandProcesses)
    .where(eq(brandProcesses.id, parsed.data.brandProcessId));
  if (!bp) return apiError(422, "Brand-process not found");

  // Prevent duplicate active assignment for same employee + brandProcess
  const existing = await db
    .select()
    .from(assignments)
    .where(eq(assignments.employeeId, parsed.data.employeeId));
  const duplicate = existing.find(
    (a) =>
      a.brandProcessId === parsed.data.brandProcessId &&
      (a.validTo === null || a.validTo >= parsed.data.validFrom)
  );
  if (duplicate) {
    return apiError(409, "Overlapping assignment already exists for this employee and brand-process");
  }

  const [created] = await db
    .insert(assignments)
    .values({
      id: crypto.randomUUID(),
      employeeId: parsed.data.employeeId,
      brandProcessId: parsed.data.brandProcessId,
      role: parsed.data.role,
      loadUnits: parsed.data.loadUnits,
      validFrom: parsed.data.validFrom,
      validTo: parsed.data.validTo ?? null,
    })
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("assignment", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ assignment: created }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const id = new URL(req.url).searchParams.get("id");
  if (!isValidUuid(id)) return apiError(400, "Invalid or missing assignment id");

  const [before] = await db.select().from(assignments).where(eq(assignments.id, id));
  if (!before) return apiError(404, "Assignment not found");

  await db.delete(assignments).where(eq(assignments.id, id));
  await markCurrentDraftNeedsRevalidation();
  await logAudit("assignment", id, "DELETE", before, null, auth.user.email);
  return NextResponse.json({ ok: true });
}

const patchAsgSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(["PRIMARY", "SHARED", "BACKUP"]).optional(),
  loadUnits: z.number().min(0.05).max(1.0).optional(),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = patchAsgSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid assignment patch", parsed.error.flatten());

  const [before] = await db
    .select()
    .from(assignments)
    .where(eq(assignments.id, parsed.data.id));
  if (!before) return apiError(404, "Assignment not found");

  const { id, ...updates } = parsed.data;
  const [updated] = await db
    .update(assignments)
    .set(updates)
    .where(eq(assignments.id, id))
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("assignment", id, "UPDATE", before, updated, auth.user.email);
  return NextResponse.json({ assignment: updated });
}
