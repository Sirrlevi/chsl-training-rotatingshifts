import { applyOverrides, computeAttendance, hasOverrides } from "./attendance-engine.ts";
import { resolveHolidayForDate } from "./holidays.ts";
import { weekdayKey } from "./time.ts";
import { uid } from "./engine-utils.ts";
import type { AttendanceManualEdit, AttendanceOverrides, AttendanceRecord, AttendanceStatusTag, HolidayDefinition, ShiftRule } from "./attendance-types.ts";
import type { ShiftCode } from "./types.ts";

export interface DayContext {
  isHoliday: boolean;
  holidayPaid: boolean;
  holidayName?: string;
  isWeeklyOff: boolean;
}

export function resolveDayContext(
  date: string,
  shiftRule: ShiftRule,
  holidays: HolidayDefinition[],
  options?: { forceWorkingDay?: boolean },
): DayContext {
  const holiday = resolveHolidayForDate(date, holidays);
  if (holiday && holiday.category !== "working") {
    return { isHoliday: true, holidayPaid: holiday.paid, holidayName: holiday.name, isWeeklyOff: false };
  }
  const weekday = weekdayKey(date);
  const cancelledWeeklyOff = holiday?.category === "working";
  const isWeeklyOff = !options?.forceWorkingDay && !cancelledWeeklyOff && shiftRule.weeklyOffWeekdays.includes(weekday);
  return { isHoliday: false, holidayPaid: false, isWeeklyOff };
}

export interface BuildAttendanceRecordInput {
  date: string;
  punchIn: string | null;
  punchOut: string | null;
  isLeave?: boolean;
  leavePaid?: boolean;
  notes?: string;
  shiftCode?: ShiftCode | "SUNDAY" | null;
  forceWorkingDay?: boolean;
}

export function buildAttendanceRecord(
  input: BuildAttendanceRecordInput,
  shiftRule: ShiftRule,
  holidays: HolidayDefinition[],
): AttendanceRecord {
  const dayContext = resolveDayContext(input.date, shiftRule, holidays, { forceWorkingDay: input.forceWorkingDay });
  const isLeave = input.isLeave ?? false;
  const leavePaid = input.leavePaid ?? false;
  const computed = computeAttendance(
    {
      date: input.date,
      shiftRuleId: shiftRule.id,
      punchIn: input.punchIn,
      punchOut: input.punchOut,
      isHoliday: dayContext.isHoliday,
      holidayPaid: dayContext.holidayPaid,
      holidayName: dayContext.holidayName,
      isWeeklyOff: dayContext.isWeeklyOff,
      isLeave,
      leavePaid,
    },
    shiftRule,
  );

  return {
    id: uid("att"),
    date: input.date,
    shiftCode: input.shiftCode ?? (shiftRule.code === "SUNDAY" ? "SUNDAY" : shiftRule.code ?? null),
    shiftRuleId: shiftRule.id,
    punchIn: input.punchIn,
    punchOut: input.punchOut,
    isHoliday: dayContext.isHoliday,
    holidayPaid: dayContext.holidayPaid,
    holidayName: dayContext.holidayName,
    isWeeklyOff: dayContext.isWeeklyOff,
    isLeave,
    leavePaid,
    computed,
    isManuallyAdjusted: false,
    notes: input.notes ?? "",
    history: [],
  };
}

/**
 * Re-derive a record from its INPUTS (punches, leave, shift, holiday context)
 * plus its explicit overrides. Never skips manual records and never trusts the
 * previously stored `computed` — so a record can't go stale after a rule,
 * holiday, shift or punch change.
 */
export function recalculateAttendanceRecord(
  record: AttendanceRecord,
  shiftRule: ShiftRule,
  holidays: HolidayDefinition[],
  options?: { forceWorkingDay?: boolean },
): AttendanceRecord {
  const dayContext = resolveDayContext(record.date, shiftRule, holidays, options);
  const auto = computeAttendance(
    {
      date: record.date,
      shiftRuleId: shiftRule.id,
      punchIn: record.punchIn,
      punchOut: record.punchOut,
      isHoliday: dayContext.isHoliday,
      holidayPaid: dayContext.holidayPaid,
      holidayName: dayContext.holidayName,
      isWeeklyOff: dayContext.isWeeklyOff,
      isLeave: record.isLeave,
      leavePaid: record.leavePaid,
    },
    shiftRule,
  );
  const overrides = hasOverrides(record.overrides) ? record.overrides : undefined;
  const merged = applyOverrides(auto, overrides, { leavePaid: record.leavePaid, holidayPaid: dayContext.holidayPaid });
  const manual = record.isManuallyAdjusted || Boolean(overrides) || record.dailyEarningOverride !== undefined;
  const statusTags: AttendanceStatusTag[] = manual && !merged.statusTags.includes("manually-adjusted") ? [...merged.statusTags, "manually-adjusted"] : merged.statusTags;
  return {
    ...record,
    shiftRuleId: shiftRule.id,
    isHoliday: dayContext.isHoliday,
    holidayPaid: dayContext.holidayPaid,
    holidayName: dayContext.holidayName,
    isWeeklyOff: dayContext.isWeeklyOff,
    overrides,
    isManuallyAdjusted: manual,
    computed: { ...merged, statusTags },
  };
}

const PAY_TAGS: AttendanceStatusTag[] = ["present", "half-day", "absent", "on-leave", "holiday", "weekly-off"];

/**
 * One-time upgrade for records saved by older builds. Old builds froze stale
 * worked/OT numbers into `computed` (and re-sent them on every edit). We drop
 * those and re-derive from punches; we only keep a status override when the
 * old record's pay-affecting status clearly differs from what punches imply
 * (e.g. someone deliberately marked Half Day / Absent).
 */
export function normalizeRecordOverrides(record: AttendanceRecord, shiftRule: ShiftRule, holidays: HolidayDefinition[], options?: { forceWorkingDay?: boolean }): AttendanceRecord {
  if (record.overrides !== undefined || !record.isManuallyAdjusted) return record;
  const fresh = recalculateAttendanceRecord({ ...record, isManuallyAdjusted: false, overrides: undefined, dailyEarningOverride: record.dailyEarningOverride }, shiftRule, holidays, options);
  const stored = record.computed.statusTags.filter((t) => t !== "manually-adjusted");
  const pick = (tags: AttendanceStatusTag[]) => PAY_TAGS.filter((t) => tags.includes(t)).sort().join("+");
  const overrides: AttendanceOverrides = {};
  if (pick(stored) !== pick(fresh.computed.statusTags) && stored.some((t) => PAY_TAGS.includes(t))) {
    overrides.statusTags = stored.filter((t) => t !== "overtime");
    overrides.paidDayFraction = record.computed.paidDayFraction;
  }
  return recalculateAttendanceRecord({ ...record, overrides: hasOverrides(overrides) ? overrides : {} }, shiftRule, holidays, options);
}

export function markManuallyAdjusted(
  record: AttendanceRecord,
  edits: Array<{ field: string; from: string; to: string }>,
  reason = "Manual attendance edit",
): AttendanceRecord {
  const at = new Date().toISOString();
  const historyEntries: AttendanceManualEdit[] = edits.map((e) => ({ at, field: e.field, from: e.from, to: e.to, reason }));
  return {
    ...record,
    isManuallyAdjusted: true,
    computed: { ...record.computed, statusTags: withManualTag(record.computed.statusTags) },
    history: [...record.history, ...historyEntries],
  };
}

export function clearManualAdjustment(record: AttendanceRecord, shiftRule: ShiftRule, holidays: HolidayDefinition[], options?: { forceWorkingDay?: boolean }): AttendanceRecord {
  return recalculateAttendanceRecord({ ...record, isManuallyAdjusted: false, overrides: undefined, dailyEarningOverride: undefined }, shiftRule, holidays, options);
}

function withManualTag(tags: AttendanceRecord["computed"]["statusTags"]): AttendanceStatusTag[] {
  return tags.includes("manually-adjusted") ? tags : [...tags, "manually-adjusted" as const];
}
