import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, holidays } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const createHolSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().min(2).max(120),
  scopeBrandId: z.string().uuid().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const rows = await db.select().from(holidays);
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return NextResponse.json({ holidays: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createHolSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid holiday payload", parsed.error.flatten());

  const [created] = await db
    .insert(holidays)
    .values({
      id: crypto.randomUUID(),
      date: parsed.data.date,
      name: parsed.data.name,
      scopeBrandId: parsed.data.scopeBrandId ?? null,
    })
    .returning();

  await markCurrentDraftNeedsRevalidation(parsed.data.date.slice(0, 7));
  await logAudit("holiday", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ holiday: created }, { status: 201 });
}
