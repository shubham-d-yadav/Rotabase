import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, pods, employees } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const patchPodSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  leadEmployeeId: z.string().uuid().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const parsed = patchPodSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid pod payload", parsed.error.flatten());

  const [before] = await db.select().from(pods).where(eq(pods.id, id));
  if (!before) return apiError(404, "Pod not found");

  if (parsed.data.leadEmployeeId) {
    const [lead] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, parsed.data.leadEmployeeId));
    if (!lead || lead.status !== "active") {
      return apiError(422, "Pod lead must be an active employee");
    }
  }

  const [updated] = await db.update(pods).set(parsed.data).where(eq(pods.id, id)).returning();
  await logAudit("pod", id, "UPDATE", before, updated, auth.user.email);
  return NextResponse.json({ pod: updated });
}
