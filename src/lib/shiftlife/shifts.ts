import {
  addDaysKey,
  compareKeys,
  daysBetween,
  elapsedMinutes,
  formatHm,
  parseHm,
  startOfWeekKey,
  weekdayKey,
} from "./time.ts";
import type {
  DayKind,
  ResolvedShift,
  ShiftCode,
  ShiftOverride,
  ShiftSettings,
  SundayJobConfig,
} from "./types.ts";

export const DEFAULT_CYCLE_START = "2026-09-21";
export const DEFAULT_SEQUENCE: ShiftCode[] = ["A", "C", "B"];

export function defaultShiftHours(): ShiftSettings["hours"] {
  return {
    A: { start: "06:00", end: "14:00", overnight: false },
    B: { start: "14:00", end: "22:00", overnight: false },
    C: { start: "22:00", end: "06:00", overnight: true },
  };
}

export function weekdayLong(n: number): string {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][n] ?? "";
}

function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Count factory workdays from cycleStart to date (start = 0). Not used for rotation any more (rotation is weekly). */
export function workdayOffset(cycleStart: string, date: string, skipWeekdays: number[]): number {
  const dir = compareKeys(date, cycleStart);
  if (dir === 0) return 0;
  const step = dir > 0 ? 1 : -1;
  let count = 0;
  let cursor = cycleStart;
  const guard = Math.abs(daysBetween(cycleStart, date)) + 2;
  for (let i = 0; i < guard; i++) {
    cursor = addDaysKey(cursor, step);
    if (!skipWeekdays.includes(weekdayKey(cursor))) count += step;
    if (cursor === date) return count;
  }
  return count;
}

export function isFactoryOffDay(date: string, skipWeekdays: number[]): boolean {
  return skipWeekdays.includes(weekdayKey(date));
}

/**
 * Which rotation week `date` belongs to, counted from the week (Monday–Sunday) that contains
 * `cycleStart`. Rotation happens weekly: the whole week keeps one shift, the next Monday moves
 * to the next entry of the sequence.
 */
export function rotationWeekIndex(cycleStart: string, date: string): number {
  return Math.floor(daysBetween(startOfWeekKey(cycleStart, 1), date) / 7);
}

/** Shift for a date with WEEKLY rotation (e.g. A this week, C next week, B after that). */
export function cycleShiftAt(
  date: string,
  cycleStart: string,
  sequence: ShiftCode[],
  skipWeekdays: number[],
): ShiftCode | null {
  if (sequence.length === 0) return null;
  if (isFactoryOffDay(date, skipWeekdays)) return null;
  const week = rotationWeekIndex(cycleStart, date);
  return sequence[posMod(week, sequence.length)] ?? null;
}

export function effectiveCycleStart(overrides: ShiftOverride[], date: string, fallback: string): string {
  const resets = overrides
    .filter((o) => o.scope === "reset-future" && o.date <= date)
    .sort((a, b) => compareKeys(b.date, a.date));
  return resets[0]?.date ?? fallback;
}

export function sequenceFromReset(
  override: ShiftOverride,
  base: ShiftCode[],
): ShiftCode[] {
  if (override.kind === "A" || override.kind === "B" || override.kind === "C") {
    const i = base.indexOf(override.kind);
    if (i <= 0) return base.slice();
    return [...base.slice(i), ...base.slice(0, i)];
  }
  return base.slice();
}

function latestReset(overrides: ShiftOverride[], date: string): ShiftOverride | undefined {
  return overrides
    .filter((o) => o.scope === "reset-future" && o.date <= date)
    .sort((a, b) => compareKeys(b.date, a.date))[0];
}

export function assignedKind(
  date: string,
  shift: ShiftSettings,
  overrides: ShiftOverride[],
): { kind: DayKind; override: ShiftOverride | null } {
  const single = overrides.find((o) => o.scope === "single" && o.date === date);
  if (single) {
    if (single.kind === "OT") {
      const code = cycleShiftAt(date, effectiveCycleStart(overrides, date, shift.cycleStart), shift.sequence, shift.skipWeekdays);
      return { kind: code ?? "OFF", override: single };
    }
    return { kind: single.kind, override: single };
  }

  const reset = latestReset(overrides, date);
  const start = reset?.date ?? shift.cycleStart;
  const seq =
    reset && (reset.kind === "A" || reset.kind === "B" || reset.kind === "C")
      ? sequenceFromReset(reset, shift.sequence)
      : shift.sequence;

  if (reset && reset.date === date) {
    if (reset.kind === "OT") {
      const code = cycleShiftAt(date, start, seq, shift.skipWeekdays);
      return { kind: code ?? "OFF", override: reset };
    }
    return { kind: reset.kind, override: reset };
  }

  const code = cycleShiftAt(date, start, seq, shift.skipWeekdays);
  return { kind: code ?? "OFF", override: null };
}

export function isSundayJobActive(date: string, job: SundayJobConfig): boolean {
  if (!job.enabled) return false;
  if (weekdayKey(date) !== 0) return false;
  return !job.skipDates.includes(date);
}

export function resolveShift(
  date: string,
  shift: ShiftSettings,
  overrides: ShiftOverride[],
  sunday: SundayJobConfig,
): ResolvedShift {
  const { kind, override } = assignedKind(date, shift, overrides);
  const code: ShiftCode | null = kind === "A" || kind === "B" || kind === "C" ? kind : null;
  const hours = code ? shift.hours[code] : null;
  const start = override?.start ?? hours?.start ?? null;
  const end = override?.end ?? hours?.end ?? null;
  const overnight = Boolean(hours?.overnight) && start !== null && end !== null && parseHm(end) <= parseHm(start);
  const endDate = overnight && start && end ? addDaysKey(date, 1) : start && end ? date : null;
  const sundayJob = isSundayJobActive(date, sunday);

  let label: string;
  if (kind === "LEAVE") label = "Leave";
  else if (kind === "OFF") label = sundayJob ? "Sunday job" : "Off";
  else if (overnight && endDate) label = `${kind}  ${start}–${end} (${endDate.slice(8)} ${monthShort(endDate)})`;
  else label = `${kind}  ${start}–${end}`;

  return {
    date,
    kind,
    code,
    start,
    end,
    endDate,
    overnight,
    label,
    override,
    sundayJob,
  };
}

function monthShort(key: string): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number(key.slice(5, 7));
  return months[m - 1] ?? "";
}

export function workIntervalsOnDate(
  date: string,
  shift: ShiftSettings,
  overrides: ShiftOverride[],
  sunday: SundayJobConfig,
): { start: string; end: string; title: string; kind: "work" | "sunday-job" | "overtime" }[] {
  const out: { start: string; end: string; title: string; kind: "work" | "sunday-job" | "overtime" }[] = [];
  const today = resolveShift(date, shift, overrides, sunday);
  const yesterday = resolveShift(addDaysKey(date, -1), shift, overrides, sunday);

  if (yesterday.overnight && yesterday.code === "C" && yesterday.end) {
    out.push({
      start: "00:00",
      end: yesterday.end,
      title: `C shift (from ${yesterday.date.slice(8)} ${monthShort(yesterday.date)})`,
      kind: "work",
    });
  }

  if (today.code && today.start && today.end) {
    if (today.overnight) {
      out.push({
        start: today.start,
        end: "24:00",
        title: `${today.code} shift`,
        kind: "work",
      });
    } else {
      out.push({
        start: today.start,
        end: today.end,
        title: `${today.code} shift`,
        kind: "work",
      });
    }
  }

  if (today.override?.kind === "OT" && today.override.extraMinutes && today.end && !today.overnight) {
    const extraEnd = formatHm(parseHm(today.end) + today.override.extraMinutes);
    out.push({
      start: today.end,
      end: extraEnd,
      title: "Overtime",
      kind: "overtime",
    });
  }

  if (today.sundayJob) {
    out.push({
      start: sunday.start,
      end: sunday.end,
      title: sunday.title,
      kind: "sunday-job",
    });
  }

  return out;
}

export function consecutiveNightShifts(
  date: string,
  shift: ShiftSettings,
  overrides: ShiftOverride[],
  sunday: SundayJobConfig,
): number {
  let n = 0;
  let cursor = date;
  for (let i = 0; i < 14; i++) {
    const r = resolveShift(cursor, shift, overrides, sunday);
    if (r.code !== "C") break;
    n += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return n;
}

export function upcomingShifts(
  from: string,
  count: number,
  shift: ShiftSettings,
  overrides: ShiftOverride[],
  sunday: SundayJobConfig,
): ResolvedShift[] {
  const out: ResolvedShift[] = [];
  let cursor = from;
  let guard = 0;
  while (out.length < count && guard < count * 4) {
    const r = resolveShift(cursor, shift, overrides, sunday);
    if (r.code || r.sundayJob || r.kind === "LEAVE") out.push(r);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return out;
}

export function shiftDurationMinutes(code: ShiftCode, hours: ShiftSettings["hours"]): number {
  const h = hours[code];
  return elapsedMinutes(h.start, h.end);
}
