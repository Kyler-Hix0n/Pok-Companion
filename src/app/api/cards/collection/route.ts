import { body, json, read, write } from "@/lib/api";
import { listCollection, upsertCard } from "@/lib/cards";

export const GET = read((req) => {
  const u = new URL(req.url).searchParams;
  return json(listCollection({ wishlist: u.get("wishlist") === "1", duplicates: u.get("dupes") === "1", set: u.get("set") ?? undefined, q: u.get("q") ?? undefined, binder: u.get("binder") ?? undefined }));
});
export const POST = write(async (req) => json(await upsertCard(await body(req)), 201));
