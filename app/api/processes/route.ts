import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, processes } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const createProcSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(120),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const rows = await db.select().from(processes);
  return NextResponse.json({ processes: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createProcSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid process payload", parsed.error.flatten());

  const [created] = await db
    .insert(processes)
    .values({
      id: crypto.randomUUID(),
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
    })
    .returning();

  await logAudit("process", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ process: created }, { status: 201 });
}
