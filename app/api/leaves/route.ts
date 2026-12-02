import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, employees, leaveRequests, rosters } from "@/db";
import { apiError, isValidDate, requireUser } from "@/lib/api-utils";
import {
  logAudit,
  markCurrentDraftNeedsRevalidation,
  runImpactAnalysis,
} from "@/services/roster-service";

const createLeaveSchema = z
  .object({
    employeeId: z.string().uuid(),
    dateFrom: z.string().refine(isValidDate, "Invalid dateFrom"),
    dateTo: z.string().refine(isValidDate, "Invalid dateTo"),
    type: z.enum(["planned", "sick", "emergency", "casual"]).default("planned"),
    status: z.enum(["requested", "approved"]).default("requested"),
    reason: z.string().max(300).optional(),
  })
  .refine((d) => d.dateFrom <= d.dateTo, {
    message: "dateFrom must be on or before dateTo",
  });

const patchLeaveSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["requested", "approved", "rejected", "cancelled"]),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const rows = await db.select().from(leaveRequests);
  rows.sort((a, b) => a.dateFrom.localeCompare(b.dateFrom));
  return NextResponse.json({ leaves: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createLeaveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid leave payload", parsed.error.flatten());

  const [emp] = await db.select().from(employees).where(eq(employees.id, parsed.data.employeeId));
  if (!emp) return apiError(404, "Employee not found");

  const [created] = await db
    .insert(leaveRequests)
    .values({
      id: crypto.randomUUID(),
      employeeId: parsed.data.employeeId,
      dateFrom: parsed.data.dateFrom,
      dateTo: parsed.data.dateTo,
      type: parsed.data.type,
      status: parsed.data.status,
      reason: parsed.data.reason ?? null,
    })
    .returning();

  await logAudit("leave_request", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ leave: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = patchLeaveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid patch payload", parsed.error.flatten());

  const [before] = await db
    .select()
    .from(leaveRequests)
    .where(eq(leaveRequests.id, parsed.data.id));
  if (!before) return apiError(404, "Leave request not found");

  const [updated] = await db
    .update(leaveRequests)
    .set({ status: parsed.data.status })
    .where(eq(leaveRequests.id, parsed.data.id))
    .returning();

  let impactReport = null;
  if (parsed.data.status === "approved") {
    const month = updated.dateFrom.slice(0, 7);
    await markCurrentDraftNeedsRevalidation(month);
    const [roster] = await db.select().from(rosters).where(eq(rosters.month, month));
    if (roster?.currentVersionId) {
      impactReport = await runImpactAnalysis(roster.currentVersionId, {
        type: "leave",
        employeeId: updated.employeeId,
        dateFrom: updated.dateFrom,
        dateTo: updated.dateTo,
      });
    }
  }

  await logAudit("leave_request", updated.id, "UPDATE_STATUS", before, updated, auth.user.email);
  return NextResponse.json({ leave: updated, impactReport });
}
