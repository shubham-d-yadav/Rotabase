import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { applyOrPreviewEdits } from "@/services/roster-service";

const editSchema = z.object({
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;
  if (!isValidUuid(vid)) return apiError(400, "Invalid version id");

  const ifMatch = req.headers.get("if-match");
  const cleanedIfMatch = ifMatch ? ifMatch.replace(/"/g, "").trim() : "";
  if (!cleanedIfMatch) {
    return apiError(400, "If-Match version number header is required");
  }
  const expectedVersionNo = Number(cleanedIfMatch);
  if (!Number.isInteger(expectedVersionNo) || expectedVersionNo < 1) {
    return apiError(400, "If-Match must be a positive integer version number");
  }

  const parsed = editSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid edit payload", parsed.error.flatten());

  try {
    const result = await applyOrPreviewEdits({
      versionId: vid,
      edits: parsed.data.edits,
      actor: auth.user.email,
      expectedVersionNo,
      previewOnly: false,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError(404, "Version not found");
    }
    if (err instanceof Error && err.message === "VERSION_CONFLICT") {
      return apiError(409, "Version has been modified; reload latest version before editing");
    }
    return apiError(500, "Failed to apply edits");
  }
}
