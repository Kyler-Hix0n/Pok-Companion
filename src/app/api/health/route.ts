import { json, read } from "@/lib/api";
import { catalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { sheetsMode } from "@/lib/sheets/sync";
import { openWritesAllowed, passwordConfigured } from "@/lib/auth";

export const GET = read(() => {
  const c = catalog();
  db().prepare("SELECT 1").get();
  return json({
    ok: true,
    species: c.species.length,
    snapshot: c.meta.generatedAt,
    sheets: sheetsMode(),
    writeProtection: passwordConfigured() ? "password" : openWritesAllowed() ? "open (development)" : "locked",
  });
});
