import { json, read } from "@/lib/api";
import { listSets } from "@/lib/cards";

export const GET = read(async () => json(await listSets()));
