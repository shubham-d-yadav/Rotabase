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
  if (rateMap.size > 500) {
    for (const [k, v] of rateMap.entries()) {
      if (v.resetAt < now) rateMap.delete(k);
    }
  }
  const rec = rateMap.get(key);
  if (!rec || rec.resetAt < now) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (rec.count >= maxRequests) return false;
  rec.count++;
  return true;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val: string | null | undefined): val is string {
  return typeof val === "string" && UUID_RE.test(val);
}

import { isValidMonth } from "./months";
export { isValidMonth };

export function isValidDate(val: string | null | undefined): val is string {
  if (typeof val !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTime(val: string | null | undefined): val is string {
  if (typeof val !== "string" || !/^\d{2}:\d{2}$/.test(val)) return false;
  const [hh, mm] = val.split(":").map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

export function csvEscape(val: string | number | null | undefined): string {
  const raw = val === null || val === undefined ? "" : String(val);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function handleDbError(err: unknown): NextResponse {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";
  if (code === "23505") {
    return apiError(409, "A record with this identifier already exists");
  }
  if (code === "23503") {
    return apiError(409, "Referenced record constraint conflict");
  }
  if (code === "22P02") {
    return apiError(400, "Invalid identifier or value format");
  }
  const requestId = crypto.randomUUID().slice(0, 8);
  console.error(`[${requestId}] DB Error:`, err);
  const message =
    process.env.NODE_ENV === "production"
      ? "INTERNAL_ERROR"
      : err instanceof Error
      ? err.message
      : "Database operation failed";
  return NextResponse.json({ error: message, requestId }, { status: 500 });
}

export function checkOrigin(req: NextRequest): boolean {
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (origin) {
    if (!host) return false;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const referer = req.headers.get("referer");
  if (referer && host) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return req.headers.get("x-requested-with")?.toLowerCase() === "rotabase";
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
