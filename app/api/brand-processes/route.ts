import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, brandProcesses, brands, processes, coverageRequirements, operatingDayRules } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const createBpSchema = z.object({
  brandId: z.string().uuid(),
  processId: z.string().uuid(),
  calendarMode: z.enum([
    "ALL_365",
    "DAILY_EXCEPT_HOLIDAYS",
    "EXCEPT_SUNDAYS_AND_HOLIDAYS",
  ]),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/).default("09:00"),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/).default("18:00"),
  shiftGroupId: z.string().min(1).default("GENERAL"),
  defaultMinStaff: z.number().int().min(1).max(20).default(1),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2026-01-01"),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const [bpRows, brandRows, procRows, covRows, odrRows] = await Promise.all([
    db.select().from(brandProcesses),
    db.select().from(brands),
    db.select().from(processes),
    db.select().from(coverageRequirements),
    db.select().from(operatingDayRules),
  ]);

  const bMap = new Map(brandRows.map((b) => [b.id, b]));
  const pMap = new Map(procRows.map((p) => [p.id, p]));

  const enriched = bpRows.map((bp) => ({
    ...bp,
    brandCode: bMap.get(bp.brandId)?.code ?? "",
    brandName: bMap.get(bp.brandId)?.name ?? "",
    podId: bMap.get(bp.brandId)?.podId ?? "",
    processCode: pMap.get(bp.processId)?.code ?? "",
    processName: pMap.get(bp.processId)?.name ?? "",
    coverageRequirements: covRows.filter((c) => c.brandProcessId === bp.id),
    operatingDayRules: odrRows.filter((o) => o.brandProcessId === bp.id),
  }));
  enriched.sort((a, b) =>
    `${a.brandCode}-${a.processCode}`.localeCompare(`${b.brandCode}-${b.processCode}`)
  );

  return NextResponse.json({ brandProcesses: enriched });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createBpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid brand-process payload", parsed.error.flatten());

  const [created] = await db
    .insert(brandProcesses)
    .values({
      id: crypto.randomUUID(),
      brandId: parsed.data.brandId,
      processId: parsed.data.processId,
      calendarMode: parsed.data.calendarMode,
      shiftStart: parsed.data.shiftStart,
      shiftEnd: parsed.data.shiftEnd,
      shiftGroupId: parsed.data.shiftGroupId,
      defaultMinStaff: parsed.data.defaultMinStaff,
      validFrom: parsed.data.validFrom,
      validTo: parsed.data.validTo ?? null,
    })
    .returning();

  await markCurrentDraftNeedsRevalidation();
  await logAudit("brand_process", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ brandProcess: created }, { status: 201 });
}
