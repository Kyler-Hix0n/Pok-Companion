import type { TabData } from "./sheets/sync";

const esc = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** RFC 4180 CSV. Leading = + - @ are prefixed with ' to avoid spreadsheet formula injection. */
export function toCsv(data: TabData): string {
  const safe = (v: unknown) => {
    const s = String(v ?? "");
    return /^[=+\-@]/.test(s) ? `'${s}` : s;
  };
  return [data.header, ...data.rows].map((r) => r.map((c) => esc(safe(c))).join(",")).join("\r\n") + "\r\n";
}
