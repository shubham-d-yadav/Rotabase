import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { applyOrPreviewEdits } from "@/services/roster-service";

const previewSchema = z.object({
  edits: z
    .array(
      z.object({
        employeeId: z.string().uuid(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        state: z.enum([
          "WORK",
          "WEEKLY_OFF",
          "HOLIDAY",
          "LEAVE",
          "COMP_OFF",
          "UNAVAILABLE",
        ]),
        isLocked: z.boolean().optional(),
        note: z.string().max(300).nullable().optional(),
        allocations: z
          .array(
            z.object({
              brandProcessId: z.string().uuid(),
              loadUnits: z.number().min(0.05).max(1.0).optional(),
            })
          )
          .optional(),
      })
    )
    .min(1),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  if (!isValidUuid(vid)) return apiError(400, "INVALID_ID");

  const parsed = previewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid preview payload", parsed.error.flatten());

  try {
    const result = await applyOrPreviewEdits({
      versionId: vid,
      edits: parsed.data.edits,
      previewOnly: true,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError(404, "Version not found");
    }
    return apiError(500, "Preview failed");
  }
}
