import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, compOffs } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const createCompOffSchema = z.object({
  employeeId: z.string().uuid(),
  earnedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  redeemOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(["earned", "approved", "redeemed", "expired"]).default("approved"),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const rows = await db.select().from(compOffs);
  return NextResponse.json({ compOffs: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createCompOffSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid comp-off payload", parsed.error.flatten());

  const [created] = await db
    .insert(compOffs)
    .values({
      id: crypto.randomUUID(),
      employeeId: parsed.data.employeeId,
      earnedOn: parsed.data.earnedOn,
      redeemOn: parsed.data.redeemOn ?? null,
      status: parsed.data.status,
    })
    .returning();

  await logAudit("comp_off", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ compOff: created }, { status: 201 });
}
