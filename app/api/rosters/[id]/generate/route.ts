import { NextRequest, NextResponse } from "next/server";
import { apiError, checkRateLimit, isValidUuid, requireUser } from "@/lib/api-utils";
import { generateAndPersistRoster } from "@/services/roster-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req, "manager");
  if ("response" in auth) return auth.response;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`generate:${ip}`, 30, 60_000)) {
    return apiError(429, "Rate limit exceeded for roster generation");
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) return apiError(400, "Invalid roster id");
  try {
    const result = await generateAndPersistRoster({
      rosterId: id,
      actor: auth.user.email,
      mode: "full",
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "ROSTER_NOT_FOUND") {
      return apiError(404, "Roster not found");
    }
    return apiError(500, "Failed to generate roster");
  }
}
