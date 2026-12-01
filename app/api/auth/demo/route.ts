import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SESSION_COOKIE_NAME, signSession } from "@/lib/auth";
import { apiError, checkOrigin, checkRateLimit } from "@/lib/api-utils";

const demoSchema = z.object({
  role: z.enum(["manager", "viewer"]),
});

export async function POST(req: NextRequest) {
  if (!checkOrigin(req)) return apiError(403, "Invalid origin");

  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`demo-login:${ip}`, 30, 60_000)) {
    return apiError(429, "Too many login attempts");
  }

  const parsed = demoSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Invalid role");

  const isManager = parsed.data.role === "manager";
  if (isManager && process.env.ENABLE_DEMO_MANAGER_LOGIN !== "true") {
    return apiError(
      403,
      "Quick demo login for manager is disabled; please sign in with credentials."
    );
  }

  const email = isManager
    ? process.env.DEMO_MANAGER_EMAIL || "manager@rotabase.local"
    : process.env.DEMO_VIEWER_EMAIL || "viewer@rotabase.local";
  const hasPasswordConfigured = isManager
    ? Boolean(process.env.DEMO_MANAGER_PASSWORD)
    : Boolean(process.env.DEMO_VIEWER_PASSWORD);

  if (!hasPasswordConfigured) {
    return apiError(403, "Demo login is not enabled for this role");
  }

  const user = {
    email,
    name: isManager ? "Operations Manager" : "Operations Viewer",
    role: parsed.data.role,
  };

  const token = signSession(user);
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";

  const res = NextResponse.json({ user });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
