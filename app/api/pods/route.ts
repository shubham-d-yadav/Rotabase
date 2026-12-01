import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, pods, employees } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const createPodSchema = z.object({
  name: z.string().min(2).max(80),
  leadEmployeeId: z.string().uuid().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const rows = await db.select().from(pods);
  return NextResponse.json({ pods: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createPodSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid pod payload", parsed.error.flatten());

  if (parsed.data.leadEmployeeId) {
    const [lead] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, parsed.data.leadEmployeeId));
    if (!lead || lead.status !== "active") {
      return apiError(422, "Pod lead must be an active employee");
    }
  }

  const [created] = await db
    .insert(pods)
    .values({
      id: crypto.randomUUID(),
      name: parsed.data.name,
      leadEmployeeId: parsed.data.leadEmployeeId ?? null,
    })
    .returning();

  await logAudit("pod", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ pod: created }, { status: 201 });
}
