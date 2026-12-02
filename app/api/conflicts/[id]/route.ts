import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, conflicts } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const ackSchema = z.object({
  status: z.enum(["open", "acknowledged"]),
  acknowledgedNote: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "Invalid conflict id");

  const parsed = ackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid conflict update", parsed.error.flatten());

  const [before] = await db.select().from(conflicts).where(eq(conflicts.id, id));
  if (!before) return apiError(404, "Conflict not found");

  const [updated] = await db
    .update(conflicts)
    .set({
      status: parsed.data.status,
      acknowledgedNote: parsed.data.acknowledgedNote ?? before.acknowledgedNote,
    })
    .where(eq(conflicts.id, id))
    .returning();

  await logAudit("conflict", id, "ACKNOWLEDGE", before, updated, auth.user.email);
  return NextResponse.json({ conflict: updated });
}
