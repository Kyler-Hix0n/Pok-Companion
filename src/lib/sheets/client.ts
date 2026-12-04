import crypto from "node:crypto";
import type { FetchLike } from "../http";

// Minimal Google Sheets v4 client authenticated with a service account (server-side only).

export interface SheetsClient {
  readonly kind: "google" | "mock";
  listTabs(): Promise<{ title: string; sheetId: number }[]>;
  addTab(title: string): Promise<void>;
  getValues(range: string): Promise<string[][]>;
  updateValues(range: string, rows: (string | number | boolean)[][]): Promise<void>;
  clearValues(range: string): Promise<void>;
}

export interface ServiceAccount { client_email: string; private_key: string }

export function loadServiceAccount(env = process.env): ServiceAccount | null {
  const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (raw) {
    const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const j = JSON.parse(text);
    if (j.client_email && j.private_key) return { client_email: j.client_email, private_key: j.private_key };
  }
  if (env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_PRIVATE_KEY)
    return { client_email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, private_key: env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n") };
  return null;
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

export function signJwt(sa: ServiceAccount, now = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`;
}

export class GoogleSheetsClient implements SheetsClient {
  readonly kind = "google" as const;
  private token: { value: string; exp: number } | null = null;
  constructor(private sa: ServiceAccount, private spreadsheetId: string, private fetchImpl: FetchLike = fetch) {}

  private async accessToken(): Promise<string> {
    if (this.token && this.token.exp > Date.now() + 60_000) return this.token.value;
    const res = await this.fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signJwt(this.sa) }).toString(),
    });
    const j = (await res.json()) as any;
    if (!res.ok) throw new Error(`Google auth failed: ${j.error_description ?? j.error ?? res.status}`);
    this.token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
    return this.token.value;
  }

  private async call(path: string, init: RequestInit = {}) {
    const res = await this.fetchImpl(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${await this.accessToken()}`, "content-type": "application/json", ...(init.headers ?? {}) },
    });
    const j = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      const msg = j?.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 403 || res.status === 404)
        throw new Error(`${msg}. Share the spreadsheet with ${this.sa.client_email} as an Editor and check the spreadsheet ID.`);
      throw new Error(`Google Sheets error: ${msg}`);
    }
    return j;
  }

  async listTabs() {
    const j = await this.call("?fields=sheets.properties(sheetId,title)");
    return (j.sheets ?? []).map((s: any) => ({ title: s.properties.title, sheetId: s.properties.sheetId }));
  }
  async addTab(title: string) {
    await this.call(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }) });
  }
  async getValues(range: string) {
    const j = await this.call(`/values/${encodeURIComponent(range)}`);
    return (j.values ?? []) as string[][];
  }
  async updateValues(range: string, rows: (string | number | boolean)[][]) {
    await this.call(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ range, majorDimension: "ROWS", values: rows }) });
  }
  async clearValues(range: string) {
    await this.call(`/values/${encodeURIComponent(range)}:clear`, { method: "POST", body: "{}" });
  }
}
