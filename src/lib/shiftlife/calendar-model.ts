import { monthKey, weekdayKey } from "./time.ts";
import type { AttendanceDayView } from "./attendance-selectors.ts";
import type { AttendanceRecord, HolidayDefinition } from "./attendance-types.ts";

/**
 * Pure view-model for the Calendar screen. All colour/letter decisions live
 * here (not in JSX) so they are unit-tested and the two modes can never drift:
 *   - "calendar"   : roster layer  (shift, weekly offs, holidays paid/unpaid)
 *   - "attendance" : same calendar + what actually happened (P / A / L / HD / H / OFF ...)
 */
export type CalendarMode = "calendar" | "attendance";

export type CalendarTone =
  | "work" | "sunday-off" | "weekly-off" | "sunday-job" | "planned-leave" | "working-override"
  | "national" | "gazetted" | "optional" | "company" | "custom"
  | "present" | "half" | "absent" | "leave" | "missing" | "unmarked"
  | "shift-a" | "shift-b" | "shift-c";

export type CalendarStyle = "plain" | "solid" | "hatch" | "dashed";

export interface CalendarBadge { text: string; tone: CalendarTone }

export interface CalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  weekday: number;
  tone: CalendarTone;
  style: CalendarStyle;
  badge: CalendarBadge | null;
  caption: string | null;
  /** Weekly off that cannot be worked/edited. */
  locked: boolean;
  selectable: boolean;
  otMinutes: number;
  /** Small dot showing the roster layer underneath an attendance letter (e.g. worked on a holiday). */
  marker: CalendarTone | null;
  late: boolean;
  manual: boolean;
  aria: string;
}

export type AttendanceKind = "present" | "half" | "absent" | "leave" | "holiday" | "off" | "missing" | "unmarked";

export interface AttendanceClass { kind: AttendanceKind; letter: string; tone: CalendarTone; paid: boolean | null }

export function holidayTone(h: HolidayDefinition): CalendarTone {
  return h.category === "working" ? "working-override" : h.category;
}

export function offTone(date: string): CalendarTone {
  return weekdayKey(date) === 0 ? "sunday-off" : "weekly-off";
}

/** Single place that turns a stored/derived record into a status letter. */
export function classifyAttendance(record: AttendanceRecord): AttendanceClass {
  const t = record.computed.statusTags;
  const worked = record.computed.workedMinutes > 0 || Boolean(record.punchIn && record.punchOut);
  if (t.includes("on-leave") && !worked) return { kind: "leave", letter: "L", tone: "leave", paid: record.leavePaid };
  if (t.includes("missing-punch") || t.includes("incomplete")) return { kind: "missing", letter: "!", tone: "missing", paid: null };
  if (t.includes("half-day")) return { kind: "half", letter: "HD", tone: "half", paid: true };
  if (t.includes("present") || (record.computed.paidDayFraction >= 1 && worked)) return { kind: "present", letter: "P", tone: "present", paid: true };
  if (t.includes("absent")) return { kind: "absent", letter: "A", tone: "absent", paid: false };
  if (t.includes("holiday")) return { kind: "holiday", letter: "H", tone: "gazetted", paid: record.holidayPaid };
  if (t.includes("weekly-off")) return { kind: "off", letter: "OFF", tone: offTone(record.date), paid: null };
  return { kind: "unmarked", letter: "–", tone: "unmarked", paid: null };
}

function shiftBadge(day: AttendanceDayView): CalendarBadge | null {
  if (day.predictedShift.sundayJob) return { text: "SJ", tone: "sunday-job" };
  const code = day.predictedShift.code;
  if (!code) return null;
  return { text: code, tone: `shift-${code.toLowerCase()}` as CalendarTone };
}

const hoursText = (minutes: number) => (minutes <= 0 ? null : `${Math.round((minutes / 60) * 10) / 10}h`);

function describe(day: AttendanceDayView | undefined, cell: Pick<CalendarCell, "tone" | "badge" | "caption" | "otMinutes" | "locked">, mode: CalendarMode): string {
  const parts: string[] = [];
  if (day?.holiday) parts.push(`${day.holiday.name}, ${day.holiday.paid ? "paid" : "unpaid"} ${day.holiday.category} holiday`);
  else if (day?.workingOverride) parts.push(`${day.workingOverride.name}, working day`);
  else if (cell.locked) parts.push("weekly off, locked");
  else if (day?.predictedShift.sundayJob) parts.push("Sunday job");
  else if (day?.predictedShift.code) parts.push(`${day.predictedShift.code} shift`);
  for (const e of day?.events ?? []) parts.push(`${e.name}, ${e.enabled ? e.category : "restricted/optional, not taken"}`);
  if (mode === "attendance" && day?.record) {
    const a = classifyAttendance(day.record);
    parts.push(`attendance ${a.kind}`);
  }
  if (cell.otMinutes > 0) parts.push(`${Math.round((cell.otMinutes / 60) * 10) / 10} hours overtime`);
  return parts.join(", ");
}

interface Base { tone: CalendarTone; style: CalendarStyle; badge: CalendarBadge | null; caption: string | null; locked: boolean }

function baseLayer(day: AttendanceDayView, date: string): Base {
  if (day.holiday) {
    return { tone: holidayTone(day.holiday), style: day.holiday.paid ? "solid" : "dashed", badge: null, caption: day.holiday.paid ? "Paid" : "Unpaid", locked: false };
  }
  if (day.workingOverride) {
    return { tone: "working-override", style: "dashed", badge: shiftBadge(day) ?? { text: "W", tone: "working-override" }, caption: "Working", locked: false };
  }
  if (day.weeklyOff && !day.predictedShift.sundayJob) {
    return { tone: offTone(date), style: "hatch", badge: null, caption: "OFF", locked: true };
  }
  if (day.predictedShift.kind === "LEAVE") {
    return { tone: "planned-leave", style: "dashed", badge: { text: "LV", tone: "planned-leave" }, caption: "Leave", locked: false };
  }
  if (day.predictedShift.sundayJob) {
    return { tone: "sunday-job", style: "solid", badge: { text: "SJ", tone: "sunday-job" }, caption: null, locked: false };
  }
  return { tone: "work", style: "plain", badge: shiftBadge(day), caption: null, locked: false };
}

export function buildCalendarCell(args: { date: string; month: string; today: string; mode: CalendarMode; day: AttendanceDayView | undefined }): CalendarCell {
  const { date, month, today, mode, day } = args;
  const inMonth = monthKey(date) === monthKey(month);
  const weekday = weekdayKey(date);
  const common = { date, day: Number(date.slice(8)), inMonth, isToday: date === today, weekday };

  if (!day || !inMonth) {
    return { ...common, tone: "work", style: "plain", badge: null, caption: null, locked: false, selectable: false, otMinutes: 0, marker: null, late: false, manual: false, aria: `${date}, outside this month` };
  }

  const base = baseLayer(day, date);
  let { tone, style, badge, caption } = base;
  let marker: CalendarTone | null = null;
  let otMinutes = 0;
  let late = false;
  let manual = false;

  if (mode === "attendance") {
    const rec = day.record;
    if (rec) {
      const a = classifyAttendance(rec);
      // A holiday record keeps the holiday's own category colour instead of the generic one.
      tone = a.kind === "holiday" && day.holiday ? holidayTone(day.holiday) : a.tone;
      style = a.paid === false || a.kind === "missing" ? "dashed" : "solid";
      badge = { text: a.letter, tone };
      const hrs = hoursText(rec.computed.workedMinutes);
      caption = a.kind === "leave" ? (rec.leavePaid ? "Paid" : "Unpaid") : a.kind === "holiday" ? (rec.holidayPaid ? "Paid" : "Unpaid") : hrs;
      if (a.kind === "present" || a.kind === "half") {
        if (day.holiday) marker = holidayTone(day.holiday);
        else if (day.weeklyOff && !day.predictedShift.sundayJob) marker = offTone(date);
      }
      otMinutes = rec.computed.overtimeMinutes;
      late = rec.computed.statusTags.includes("late");
      manual = rec.isManuallyAdjusted;
    } else if (day.holiday) {
      badge = { text: "H", tone };
    } else if (base.locked) {
      badge = { text: "OFF", tone };
      caption = null;
    } else if (day.predictedShift.kind === "LEAVE") {
      badge = { text: "L", tone: "leave" };
      tone = "leave";
      caption = "Planned";
    } else if (date < today) {
      tone = "unmarked";
      style = "dashed";
      badge = { text: "–", tone: "unmarked" };
      caption = null;
    } else if (badge) {
      // Today / upcoming shift: show it as plain text so a shift letter ("A") can never be
      // mistaken for the Absent status letter ("A").
      caption = badge.text.length === 1 ? `${badge.text} shift` : badge.text;
      badge = null;
    }
  }

  if (!marker && day.events.length > 0) marker = holidayTone(day.events[0]!);
  const cell = { ...common, tone, style, badge, caption, locked: base.locked, selectable: !base.locked, otMinutes, marker, late, manual, aria: "" };
  cell.aria = `${date}: ${describe(day, cell, mode)}`;
  return cell;
}

export interface MonthStats {
  calendarDays: number;
  workingDays: number;
  weeklyOffs: number;
  sundayJobs: number;
  holidays: { total: number; paid: number; unpaid: number };
  present: number;
  half: number;
  absent: number;
  leave: number;
  missing: number;
  unmarked: number;
  late: number;
  otMinutes: number;
}

export function buildMonthStats(days: AttendanceDayView[], today: string): MonthStats {
  const s: MonthStats = { calendarDays: days.length, workingDays: 0, weeklyOffs: 0, sundayJobs: 0, holidays: { total: 0, paid: 0, unpaid: 0 }, present: 0, half: 0, absent: 0, leave: 0, missing: 0, unmarked: 0, late: 0, otMinutes: 0 };
  for (const d of days) {
    const locked = d.weeklyOff && !d.predictedShift.sundayJob;
    if (d.holiday) { s.holidays.total++; d.holiday.paid ? s.holidays.paid++ : s.holidays.unpaid++; }
    else if (locked) s.weeklyOffs++;
    else s.workingDays++;
    if (d.predictedShift.sundayJob) s.sundayJobs++;
    const rec = d.record;
    if (rec) {
      const a = classifyAttendance(rec);
      if (a.kind === "present") s.present++;
      else if (a.kind === "half") s.half++;
      else if (a.kind === "absent") s.absent++;
      else if (a.kind === "leave") s.leave++;
      else if (a.kind === "missing") s.missing++;
      if (rec.computed.statusTags.includes("late")) s.late++;
      s.otMinutes += rec.computed.overtimeMinutes;
    } else if (!d.holiday && !locked && d.date < today) {
      s.unmarked++;
    }
  }
  return s;
}

export interface MonthHolidayRow {
  date: string;
  holiday: HolidayDefinition;
  tone: CalendarTone;
  working: boolean;
  /** True for festival events that are not a day off (restricted, not taken). */
  eventOnly: boolean;
}

export function monthHolidayRows(days: AttendanceDayView[]): MonthHolidayRow[] {
  const rows: MonthHolidayRow[] = [];
  for (const d of days) {
    if (d.holiday) rows.push({ date: d.date, holiday: d.holiday, tone: holidayTone(d.holiday), working: false, eventOnly: false });
    else if (d.workingOverride) rows.push({ date: d.date, holiday: d.workingOverride, tone: "working-override", working: true, eventOnly: false });
    for (const e of d.events) {
      rows.push({ date: d.date, holiday: e, tone: holidayTone(e), working: false, eventOnly: !e.enabled });
    }
  }
  return rows;
}
