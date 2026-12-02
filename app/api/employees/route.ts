import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, employees, pods, weeklyOffRules, employeePodHistory } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const createEmpSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(120),
  podId: z.string().uuid(),
  weeklyOffPerWeek: z.number().int().min(0).max(3).default(1),
  maxConsecutiveDays: z.number().int().min(1).max(14).default(6),
  worksAsLead: z.boolean().default(false),
  joinedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2026-01-01"),
  preferredWeekdays: z.array(z.number().int().min(0).max(6)).default([0]),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const { searchParams } = new URL(req.url);
  const podId = searchParams.get("pod");
  const status = searchParams.get("status");
  const q = searchParams.get("q")?.toLowerCase();

  let rows = await db.select().from(employees);
  if (podId) rows = rows.filter((r) => r.podId === podId);
  if (status) rows = rows.filter((r) => r.status === status);
  if (q) {
    rows = rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
    );
  }
  rows.sort((a, b) => a.code.localeCompare(b.code));
  return NextResponse.json({ employees: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createEmpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid employee payload", parsed.error.flatten());

  const [pod] = await db.select().from(pods).where(eq(pods.id, parsed.data.podId));
  if (!pod) return apiError(422, "Pod not found");

  const empId = crypto.randomUUID();
  try {
    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(employees)
        .values({
          id: empId,
          code: parsed.data.code,
          name: parsed.data.name,
          podId: parsed.data.podId,
          status: "active",
          weeklyOffPerWeek: parsed.data.weeklyOffPerWeek,
          maxConsecutiveDays: parsed.data.maxConsecutiveDays,
          worksAsLead: parsed.data.worksAsLead,
          joinedOn: parsed.data.joinedOn,
          leftOn: null,
        })
        .returning();

      await tx.insert(employeePodHistory).values({
        id: crypto.randomUUID(),
        employeeId: empId,
        podId: parsed.data.podId,
        validFrom: parsed.data.joinedOn,
        validTo: null,
      });

      await tx.insert(weeklyOffRules).values({
        id: crypto.randomUUID(),
        employeeId: empId,
        mode: "ROTATING",
        fixedWeekday: null,
        preferredWeekdays: parsed.data.preferredWeekdays,
      });

      return row;
    });

    await logAudit("employee", empId, "CREATE", null, created, auth.user.email);
    return NextResponse.json({ employee: created }, { status: 201 });
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "23505") {
      return apiError(409, "Employee code already exists");
    }
    return apiError(500, "Failed to create employee");
  }
}
