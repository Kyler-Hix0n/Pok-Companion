import type { SheetsClient } from "./client";

// In-memory spreadsheet implementing the same interface as the Google client.
// Supports the A1 forms the sync uses: 'Tab'!A1, 'Tab'!A1:Z, 'Tab'!A5:Z.

export interface MockState { tabs: { title: string; sheetId: number; rows: string[][] }[] }

export function parseRange(range: string): { tab: string; startRow: number } {
  const m = /^'?(.*?)'?!([A-Z]+)(\d+)?(?::[A-Z]+\d*)?$/.exec(range);
  if (!m) return { tab: range.replace(/^'|'$/g, ""), startRow: 1 };
  return { tab: m[1].replace(/''/g, "'"), startRow: m[3] ? Number(m[3]) : 1 };
}

export class MockSheetsClient implements SheetsClient {
  readonly kind = "mock" as const;
  calls: string[] = [];
  constructor(public state: MockState = { tabs: [{ title: "Sheet1", sheetId: 0, rows: [] }] }, private onChange?: (s: MockState) => void) {}

  private tab(title: string) {
    const t = this.state.tabs.find((x) => x.title === title);
    if (!t) throw new Error(`Unable to parse range: ${title}`);
    return t;
  }
  async listTabs() {
    this.calls.push("listTabs");
    return this.state.tabs.map(({ title, sheetId }) => ({ title, sheetId }));
  }
  async addTab(title: string) {
    this.calls.push(`addTab ${title}`);
    if (this.state.tabs.some((t) => t.title === title)) throw new Error(`A sheet with the name "${title}" already exists`);
    this.state.tabs.push({ title, sheetId: Math.max(0, ...this.state.tabs.map((t) => t.sheetId)) + 1, rows: [] });
    this.onChange?.(this.state);
  }
  async getValues(range: string) {
    this.calls.push(`get ${range}`);
    const { tab, startRow } = parseRange(range);
    const rows = this.tab(tab).rows.slice(startRow - 1);
    while (rows.length && rows[rows.length - 1].every((c) => c === "")) rows.pop();
    return rows.map((r) => [...r]);
  }
  async updateValues(range: string, rows: (string | number | boolean)[][]) {
    this.calls.push(`update ${range} (${rows.length})`);
    const { tab, startRow } = parseRange(range);
    const t = this.tab(tab);
    rows.forEach((r, i) => (t.rows[startRow - 1 + i] = r.map((c) => String(c))));
    this.onChange?.(this.state);
  }
  async clearValues(range: string) {
    this.calls.push(`clear ${range}`);
    const { tab, startRow } = parseRange(range);
    const t = this.tab(tab);
    t.rows = t.rows.slice(0, startRow - 1);
    this.onChange?.(this.state);
  }
}
