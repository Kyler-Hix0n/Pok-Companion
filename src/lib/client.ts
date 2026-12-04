"use client";

// Small browser-side helpers: JSON API calls with error toasts.

export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error ?? `Request failed (${res.status})`;
    toast(msg, "error");
    throw new Error(msg);
  }
  return data as T;
}

export function toast(message: string, kind: "info" | "error" = "info") {
  window.dispatchEvent(new CustomEvent("lp-toast", { detail: { message, kind } }));
}
