import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, brands } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit, markCurrentDraftNeedsRevalidation } from "@/services/roster-service";

const patchBrandSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  podId: z.string().uuid().optional(),
  active: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const parsed = patchBrandSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid brand payload", parsed.error.flatten());

  const [before] = await db.select().from(brands).where(eq(brands.id, id));
  if (!before) return apiError(404, "Brand not found");

  const [updated] = await db.update(brands).set(parsed.data).where(eq(brands.id, id)).returning();
  await markCurrentDraftNeedsRevalidation();
  await logAudit("brand", id, "UPDATE", before, updated, auth.user.email);
  return NextResponse.json({ brand: updated });
}
