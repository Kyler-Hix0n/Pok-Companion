import { json, read } from "@/lib/api";
import { getMockClient } from "@/lib/sheets/sync";

/** Demo mode: inspect the local mock spreadsheet. */
export const GET = read(() => json(getMockClient().state));
