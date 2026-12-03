import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, brandProcesses, brands, processes, coverageRequirements, holidays, operatingDayRules } from "@/db";
import { apiError, isValidMonth, isValidUuid, requireUser } from "@/lib/api-utils";
import { getDefaultMonth } from "@/lib/months";
import { getMonthDates, resolveDemand } from "@/engine";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const createCovSchema = z.object({
  daySelector: z.enum(["weekday", "date", "range", "holiday"]),
  weekday: z.number().int().min(0).max(6).nullable().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  minStaff: z.number().int().min(0).max(50),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2026-01-01"),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");
  const rawMonth = new URL(req.url).searchParams.get("month");
  const month = rawMonth ?? getDefaultMonth();
  if (!isValidMonth(month)) {
    return apiError(400, "Invalid month format YYYY-MM");
  }

  const [bp] = await db.select().from(brandProcesses).where(eq(brandProcesses.id, id));
  if (!bp) return apiError(404, "Brand-process not found");

  const [brand] = await db.select().from(brands).where(eq(brands.id, bp.brandId));
  const [proc] = await db.select().from(processes).where(eq(processes.id, bp.processId));
  const [covRows, odrRows, holRows] = await Promise.all([
    db.select().from(coverageRequirements).where(eq(coverageRequirements.brandProcessId, id)),
    db.select().from(operatingDayRules).where(eq(operatingDayRules.brandProcessId, id)),
    db.select().from(holidays),
  ]);

  const enrichedBp = {
    ...bp,
    brandCode: brand?.code ?? "",
    brandName: brand?.name ?? "",
    processCode: proc?.code ?? "",
    processName: proc?.name ?? "",
  };

  const preview = getMonthDates(month).map((date) => ({
    date,
    ...resolveDemand(enrichedBp, date, odrRows, covRows, holRows),
  }));

  return NextResponse.json({ coverageRequirements: covRows, preview });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const parsed = createCovSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid coverage rule", parsed.error.flatten());

  const [created] = await db
    .insert(coverageRequirements)
    .values({
      id: crypto.randomUUID(),
      brandProcessId: id,
      daySelector: parsed.data.daySelector,
      weekday: parsed.data.weekday ?? null,
      dateFrom: parsed.data.dateFrom ?? null,
      dateTo: parsed.data.dateTo ?? null,
      minStaff: parsed.data.minStaff,
      validFrom: parsed.data.validFrom,
      validTo: parsed.data.validTo ?? null,
    })
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("coverage_requirement", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ coverageRequirement: created }, { status: 201 });
}
