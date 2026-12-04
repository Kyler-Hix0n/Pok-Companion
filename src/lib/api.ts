import { NextResponse } from "next/server";
import { ProviderError } from "./http";
import { AuthError, requireWrite } from "./auth";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

function errorResponse(e: unknown) {
  if (e instanceof AuthError) return json({ error: e.message }, 401);
  if (e instanceof ProviderError) return json({ error: e.message, provider: e.provider }, e.status === 404 ? 404 : 502);
  const status = (e as { status?: number })?.status;
  if (status && status >= 400 && status < 500) return json({ error: (e as Error).message }, status);
  console.error(e);
  return json({ error: "Internal error" }, 500);
}

/** Wrap a read handler with JSON error handling. */
export function read<A extends unknown[]>(fn: (req: Request, ...a: A) => Promise<Response> | Response) {
  return async (req: Request, ...a: A) => {
    try {
      return await fn(req, ...a);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Wrap a mutating handler: enforces write protection, then JSON error handling. */
export function write<A extends unknown[]>(fn: (req: Request, ...a: A) => Promise<Response> | Response) {
  return async (req: Request, ...a: A) => {
    try {
      requireWrite(req);
      return await fn(req, ...a);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function body<T = any>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    const e = new Error("Invalid JSON body") as Error & { status: number };
    e.status = 400;
    throw e;
  }
}

export const intParam = (v: string | null | undefined) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
