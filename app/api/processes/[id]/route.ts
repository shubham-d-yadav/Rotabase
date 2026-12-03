import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, processes } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const patchProcSchema = z.object({
  name: z.string().min(2).max(120).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "INVALID_ID");

  const parsed = patchProcSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid process payload", parsed.error.flatten());

  const [before] = await db.select().from(processes).where(eq(processes.id, id));
  if (!before) return apiError(404, "Process not found");

  const [updated] = await db.update(processes).set(parsed.data).where(eq(processes.id, id)).returning();
  await logAudit("process", id, "UPDATE", before, updated, auth.user.email);
  return NextResponse.json({ process: updated });
}
