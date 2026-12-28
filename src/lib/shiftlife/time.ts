/** Calendar dates as YYYY-MM-DD. Arithmetic uses UTC date parts so month/year/leap boundaries stay correct. */

export const DEFAULT_TZ = "Asia/Kolkata";

export function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

export function parseDateKey(key: string): { y: number; m: number; d: number } {
  const [y, m, d] = key.split("-").map((p) => Number(p));
  if (!y || !m || !d) throw new Error(`Invalid date key: ${key}`);
  return { y, m, d };
}

export function makeDateKey(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function addDaysKey(key: string, n: number): string {
  const { y, m, d } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return makeDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function weekdayKey(key: string): number {
  const { y, m, d } = parseDateKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function daysBetween(a: string, b: string): number {
  const pa = parseDateKey(a);
  const pb = parseDateKey(b);
  const da = Date.UTC(pa.y, pa.m - 1, pa.d);
  const db = Date.UTC(pb.y, pb.m - 1, pb.d);
  return Math.round((db - da) / 86_400_000);
}

export function dateKeyInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function hmInZone(date: Date, timeZone: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return { hour, minute };
}

export function parseHm(hm: string): number {
  const [h, m] = hm.split(":").map((p) => Number(p));
  return h * 60 + m;
}

export function formatHm(mins: number): string {
  const normalized = ((mins % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

export function minutesOfDay(date: Date, timeZone: string): number {
  const { hour, minute } = hmInZone(date, timeZone);
  return hour * 60 + minute;
}

export function formatDateLong(key: string): string {
  const { y, m, d } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function formatDateShort(key: string): string {
  const { y, m, d } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
}

export function monthLabel(key: string): string {
  const { y, m, d } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function weekdayName(key: string, style: "short" | "long" = "short"): string {
  const { y, m, d } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: style,
    timeZone: "UTC",
  }).format(dt);
}

export function monthKey(key: string): string {
  const { y, m } = parseDateKey(key.length === 7 ? `${key}-01` : key);
  return `${y}-${pad2(m)}`;
}

/** Return every real calendar date in a month. Never concatenate a day onto YYYY-MM-01. */
export function monthDateKeys(key: string): string[] {
  const start = startOfMonthKey(key.length === 7 ? `${key}-01` : key);
  const end = endOfMonthKey(start);
  const out: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    out.push(cursor);
    cursor = addDaysKey(cursor, 1);
  }
  return out;
}

export function startOfMonthKey(key: string): string {
  const { y, m } = parseDateKey(key);
  return makeDateKey(y, m, 1);
}

export function endOfMonthKey(key: string): string {
  const { y, m } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m, 0));
  return makeDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function startOfWeekKey(key: string, weekStartsOn = 1): string {
  const wd = weekdayKey(key);
  const diff = (wd - weekStartsOn + 7) % 7;
  return addDaysKey(key, -diff);
}

export function formatDuration(mins: number): string {
  const sign = mins < 0 ? "-" : "";
  const abs = Math.abs(Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m}m`;
  if (m === 0) return `${sign}${h}h`;
  return `${sign}${h}h ${m}m`;
}

export function formatClock(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** Duration of a sleep interval that may cross midnight. */
export function elapsedMinutes(startHm: string, endHm: string): number {
  const a = parseHm(startHm);
  const b = parseHm(endHm);
  if (b > a) return b - a;
  return 1440 - a + b;
}

export function monthGrid(monthKey: string): string[] {
  const start = startOfMonthKey(monthKey);
  const end = endOfMonthKey(monthKey);
  const lead = weekdayKey(start);
  // Week starts Monday
  const leadPad = (lead + 6) % 7;
  const first = addDaysKey(start, -leadPad);
  const cells: string[] = [];
  for (let i = 0; i < 42; i++) cells.push(addDaysKey(first, i));
  // Drop trailing week if it is entirely next month
  const last = cells[41]!;
  if (last.slice(0, 7) !== end.slice(0, 7) && cells[35] && cells[35] > end) {
    return cells.slice(0, 35);
  }
  return cells;
}
