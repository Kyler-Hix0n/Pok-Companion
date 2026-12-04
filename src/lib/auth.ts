import crypto from "node:crypto";

// Write protection. Reads are open; every mutating API route calls requireWrite().
//
//  APP_PASSWORD set    -> writes need a signed session cookie (POST /api/auth/login)
//                         or "Authorization: Bearer <APP_PASSWORD>" for scripts.
//  APP_PASSWORD unset  -> writes allowed in development only. In production they're
//                         refused unless ALLOW_OPEN_WRITES=1 (e.g. behind your own VPN/proxy auth).

export const SESSION_COOKIE = "lp_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

const secret = () => process.env.SESSION_SECRET || `lp:${process.env.APP_PASSWORD ?? ""}`;
const sign = (payload: string) => crypto.createHmac("sha256", secret()).update(payload).digest("base64url");

export function passwordConfigured() {
  return !!process.env.APP_PASSWORD;
}

export function openWritesAllowed() {
  if (passwordConfigured()) return false;
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_OPEN_WRITES === "1";
}

export function checkPassword(pw: string): boolean {
  const expected = process.env.APP_PASSWORD ?? "";
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(pw).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(now = Date.now()): string {
  const exp = Math.floor(now / 1000) + MAX_AGE_S;
  const payload = `v1.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = sign(payload);
  if (expected.length !== parts[2].length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts[2]))) return false;
  return Number(parts[1]) * 1000 > now;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  path: "/",
  maxAge: MAX_AGE_S,
};

function cookieFrom(req: Request, name: string) {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return undefined;
}

export function canWrite(req: Request): boolean {
  if (openWritesAllowed()) return true;
  if (!passwordConfigured()) return false;
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ") && checkPassword(auth.slice(7))) return true;
  return verifySessionToken(cookieFrom(req, SESSION_COOKIE));
}

/** For server components: is the current visitor allowed to write? */
export function canWriteWithCookie(token: string | undefined): boolean {
  if (openWritesAllowed()) return true;
  return passwordConfigured() && verifySessionToken(token);
}

export class AuthError extends Error {
  status = 401;
  constructor() {
    super(
      passwordConfigured()
        ? "Sign in to make changes"
        : "Writes are disabled: set APP_PASSWORD (or ALLOW_OPEN_WRITES=1) before exposing the app publicly",
    );
  }
}

export function requireWrite(req: Request) {
  if (!canWrite(req)) throw new AuthError();
}
