import { NextResponse } from "next/server";
import { body } from "@/lib/api";
import { checkPassword, createSessionToken, passwordConfigured, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

const attempts = new Map<string, { n: number; t: number }>();

export async function POST(req: Request) {
  if (!passwordConfigured()) return NextResponse.json({ error: "APP_PASSWORD is not configured" }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const a = attempts.get(ip);
  if (a && a.n >= 10 && Date.now() - a.t < 15 * 60_000) return NextResponse.json({ error: "Too many attempts; try again later" }, { status: 429 });
  const { password } = await body<{ password: string }>(req).catch(() => ({ password: "" }));
  if (!checkPassword(String(password ?? ""))) {
    attempts.set(ip, { n: (a?.n ?? 0) + 1, t: Date.now() });
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(), sessionCookieOptions);
  return res;
}
