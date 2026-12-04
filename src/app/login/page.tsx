"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const router = useRouter();
  return (
    <form
      className="card mx-auto mt-8 max-w-sm space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
        if (r.ok) { router.push("/"); router.refresh(); }
        else setErr((await r.json()).error ?? "Sign-in failed");
      }}
    >
      <h1 className="h1">Sign in</h1>
      <p className="muted">Enter the app password to make changes.</p>
      <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn btn-primary w-full">Sign in</button>
    </form>
  );
}
