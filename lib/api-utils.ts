import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, SessionUser, UserRole } from "./auth";

const rateMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const rec = rateMap.get(key);
  if (!rec || rec.resetAt < now) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (rec.count >= maxRequests) return false;
  rec.count++;
  return true;
}

export function checkOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Same-origin or curl/test client without Origin header
  const host = req.headers.get("host");
  if (!host) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export function apiError(
  status: number,
  message: string,
  details?: unknown
): NextResponse {
  const requestId = crypto.randomUUID().slice(0, 8);
  return NextResponse.json(
    {
      error: message,
      requestId,
      ...(details !== undefined ? { details } : {}),
    },
    { status }
  );
}

export async function requireUser(
  req: NextRequest,
  requiredRole?: UserRole
): Promise<{ user: SessionUser } | { response: NextResponse }> {
  if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method) && !checkOrigin(req)) {
    return { response: apiError(403, "Invalid origin") };
  }
  const user = await getSessionUser();
  if (!user) {
    return { response: apiError(401, "Authentication required") };
  }
  if (requiredRole === "manager" && user.role !== "manager") {
    return { response: apiError(403, "Manager role required") };
  }
  return { user };
}
