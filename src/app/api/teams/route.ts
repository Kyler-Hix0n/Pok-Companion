import { body, json, read, write } from "@/lib/api";
import { createTeam, listTeams } from "@/lib/teams";

export const GET = read(() => json(listTeams()));
export const POST = write(async (req) => json(createTeam(await body(req)), 201));
