import crypto from "crypto";
import { cookies } from "next/headers";

export type UserRole = "manager" | "viewer";

export interface SessionUser {
  email: string;
  name: string;
  role: UserRole;
  exp: number;
}

const COOKIE_NAME = "rotabase_session";

const devEphemeralSecret = crypto.randomBytes(32).toString("hex");

function getSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable is required in production");
  }
  return devEphemeralSecret;
}

export function signSession(user: Omit<SessionUser, "exp">): string {
  const payload: SessionUser = {
    ...user,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<SessionUser>;
    if (
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now() ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      (parsed.role !== "manager" && parsed.role !== "viewer")
    ) {
      return null;
    }
    return parsed as SessionUser;
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function authenticateCredentials(
  email: string,
  password: string
): Omit<SessionUser, "exp"> | null {
  const managerEmail = process.env.DEMO_MANAGER_EMAIL || "manager@rotabase.local";
  const managerPassword = process.env.DEMO_MANAGER_PASSWORD;
  const viewerEmail = process.env.DEMO_VIEWER_EMAIL || "viewer@rotabase.local";
  const viewerPassword = process.env.DEMO_VIEWER_PASSWORD;

  if (
    managerPassword &&
    email.toLowerCase() === managerEmail.toLowerCase() &&
    timingSafeEqualStr(password, managerPassword)
  ) {
    return { email: managerEmail, name: "Operations Manager", role: "manager" };
  }

  if (
    viewerPassword &&
    email.toLowerCase() === viewerEmail.toLowerCase() &&
    timingSafeEqualStr(password, viewerPassword)
  ) {
    return { email: viewerEmail, name: "Operations Viewer", role: "viewer" };
  }

  return null;
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
