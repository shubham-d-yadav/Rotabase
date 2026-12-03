import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, holidays } from "@/db";
import { apiError, handleDbError, isValidDate, requireUser } from "@/lib/api-utils";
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
  if (!parsed.success || !isValidDate(parsed.data.date)) {
    return apiError(400, "Invalid holiday payload", parsed.success ? undefined : parsed.error.flatten());
  }

  const scopeBrandId = parsed.data.scopeBrandId ?? null;
  const existing = await db
    .select({ id: holidays.id })
    .from(holidays)
    .where(
      and(
        eq(holidays.date, parsed.data.date),
        scopeBrandId ? eq(holidays.scopeBrandId, scopeBrandId) : isNull(holidays.scopeBrandId)
      )
    );
  if (existing.length > 0) {
    return apiError(409, "HOLIDAY_EXISTS");
  }

  try {
    const [created] = await db
      .insert(holidays)
      .values({
        id: crypto.randomUUID(),
        date: parsed.data.date,
        name: parsed.data.name,
        scopeBrandId,
      })
      .returning();

    await markCurrentDraftNeedsRevalidation(parsed.data.date.slice(0, 7));
    await logAudit("holiday", created.id, "CREATE", null, created, auth.user.email);
    return NextResponse.json({ holiday: created }, { status: 201 });
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "23505") {
      return apiError(409, "HOLIDAY_EXISTS");
    }
    return handleDbError(err);
  }
}
