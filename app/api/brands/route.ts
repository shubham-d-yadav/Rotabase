import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, brands, pods } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const createBrandSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(120),
  podId: z.string().uuid(),
});

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const rows = await db.select().from(brands);
  rows.sort((a, b) => a.code.localeCompare(b.code));
  return NextResponse.json({ brands: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const parsed = createBrandSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid brand payload", parsed.error.flatten());

  const [pod] = await db.select().from(pods).where(eq(pods.id, parsed.data.podId));
  if (!pod) return apiError(422, "Pod not found");

  const [created] = await db
    .insert(brands)
    .values({
      id: crypto.randomUUID(),
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      podId: parsed.data.podId,
      active: true,
    })
    .returning();

  await logAudit("brand", created.id, "CREATE", null, created, auth.user.email);
  return NextResponse.json({ brand: created }, { status: 201 });
}
