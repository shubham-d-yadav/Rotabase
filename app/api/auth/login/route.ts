import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateCredentials,
  SESSION_COOKIE_NAME,
  signSession,
} from "@/lib/auth";
import { apiError, checkOrigin, checkRateLimit } from "@/lib/api-utils";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  if (!checkOrigin(req)) return apiError(403, "Invalid origin");

  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`login:${ip}`, 20, 60_000)) {
    return apiError(429, "Too many login attempts, please try again shortly");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "Invalid JSON");
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "Invalid email or password format", parsed.error.flatten());
  }

  const user = authenticateCredentials(parsed.data.email, parsed.data.password);
  if (!user) {
    return apiError(401, "Invalid credentials");
  }

  const token = signSession(user);
  const res = NextResponse.json({ user });
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
