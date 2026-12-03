import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, approvals, rosterVersions } from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { logAudit } from "@/services/roster-service";

const approveSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  if (!isValidUuid(vid)) return apiError(400, "INVALID_ID");

  const parsed = approveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid approval payload", parsed.error.flatten());

  const [ver] = await db.select().from(rosterVersions).where(eq(rosterVersions.id, vid));
  if (!ver) return apiError(404, "Version not found");

  const [created] = await db
    .insert(approvals)
    .values({
      id: crypto.randomUUID(),
      versionId: vid,
      role: auth.user.role,
      actor: auth.user.email,
      decision: parsed.data.decision,
      note: parsed.data.note ?? null,
    })
    .returning();

  await logAudit("approval", created.id, "APPROVE", null, created, auth.user.email);
  return NextResponse.json({ approval: created }, { status: 201 });
}
