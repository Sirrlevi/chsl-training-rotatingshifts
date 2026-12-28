import { computeDailyEarning, computeMonthlySalary, resolveOtHourlyRate } from "./salary-engine.ts";
import { holidaysForDate, resolveHolidayForDate } from "./holidays.ts";
import { resolveShift } from "./shifts.ts";
import { rederiveRecord } from "./attendance-actions.ts";
import { endOfMonthKey, monthDateKeys, monthKey, weekdayKey } from "./time.ts";
import type { AttendanceRecord, HolidayDefinition, MonthlySalaryBreakdown, SalaryConfig } from "./attendance-types.ts";
import type { AppState, ResolvedShift } from "./types.ts";
import type { MonthlyAttendanceSummary } from "./salary-engine.ts";

export interface AttendanceDayView {
  date: string;
  record: AttendanceRecord | null;
  predictedShift: ResolvedShift;
  /** A real holiday (national/gazetted/optional/company/custom). Never a "working day" override. */
  holiday: HolidayDefinition | null;
  /** "Working day" override: cancels a weekly off. It is NOT a holiday and must never be paid as one. */
  workingOverride: HolidayDefinition | null;
  /** Other holidays/events on this date that do not count as a day off
   * (restricted holidays not taken, a second festival the same day). */
  events: HolidayDefinition[];
  weeklyOff: boolean;
}

export function recordsForMonth(records: AttendanceRecord[], month: string): AttendanceRecord[] {
  const key = monthKey(month.length === 7 ? `${month}-01` : month);
  return records.filter((r) => r.date.startsWith(key)).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Every screen (attendance list, calendar, salary) reads records through this
 * function, so they can never disagree: stored `computed` is never trusted, each
 * record is re-derived from its punches + overrides + the CURRENT rules/holidays.
 */
export function derivedRecord(state: AppState, record: AttendanceRecord): AttendanceRecord {
  if (!state.shiftRules?.length) return record;
  try {
    return rederiveRecord(state, record);
  } catch {
    return record;
  }
}

export function derivedRecordsForMonth(state: AppState, month: string): AttendanceRecord[] {
  return recordsForMonth(state.attendanceRecords, month).map((r) => derivedRecord(state, r));
}

export function attendanceDaysForMonth(state: AppState, month: string): AttendanceDayView[] {
  const normalized = monthKey(month.length === 7 ? `${month}-01` : month);
  const records = new Map(derivedRecordsForMonth(state, normalized).map((r) => [r.date, r]));
  return monthDateKeys(`${normalized}-01`).map((date) => {
    const predictedShift = resolveShift(date, state.shift, state.overrides, state.sundayJob);
    const resolved = resolveHolidayForDate(date, state.holidays);
    const workingOverride = resolved?.category === "working" ? resolved : null;
    const holiday = resolved && resolved.category !== "working" ? resolved : null;
    const weeklyOff = !workingOverride && !predictedShift.sundayJob && (predictedShift.kind === "OFF" || weekdayKey(date) === 0 && state.shift.skipWeekdays.includes(0));
    const events = holidaysForDate(date, state.holidays).filter(
      (h) => h.id !== holiday?.id && h.id !== workingOverride?.id && h.category !== "working",
    );
    return { date, record: records.get(date) ?? null, predictedShift, holiday, workingOverride, events, weeklyOff };
  });
}

export function summarizeMonth(state: AppState, month: string): MonthlyAttendanceSummary & { weeklyOffDays: number } {
  const days = attendanceDaysForMonth(state, month);
  let presentDays = 0;
  let halfDays = 0;
  let paidHolidays = 0;
  let paidWeeklyOffDays = 0;
  let paidLeaveDays = 0;
  let absentDays = 0;
  let overtimeMinutesTotal = 0;
  let weeklyOffDays = 0;
  let workingDaysInMonth = 0;

  for (const day of days) {
    if (day.weeklyOff) weeklyOffDays++;
    if (day.holiday && day.holiday.paid) paidHolidays++;
    else if (day.weeklyOff && Boolean(state.salaryConfig?.weeklyOffPaid)) paidWeeklyOffDays++;
    if (!day.weeklyOff && !day.holiday) workingDaysInMonth++;
    const r = day.record;
    if (!r) continue;
    const tags = r.computed.statusTags;
    if (tags.includes("half-day")) halfDays++;
    else if (tags.includes("present") || (r.computed.paidDayFraction >= 1 && r.computed.workedMinutes > 0 && !tags.includes("on-leave"))) presentDays++;
    if (tags.includes("absent")) absentDays++;
    if (tags.includes("on-leave") && r.leavePaid) paidLeaveDays++;
    overtimeMinutesTotal += r.computed.overtimeMinutes;
  }

  return { presentDays, halfDays, paidHolidays, paidWeeklyOffDays, paidLeaveDays, absentDays, overtimeMinutesTotal, workingDaysInMonth, weeklyOffDays };
}

export function computeMonthlySalaryFromRecords(
  month: string,
  records: AttendanceRecord[],
  daysInMonth: number,
  salaryConfig: SalaryConfig,
  state?: AppState,
): MonthlySalaryBreakdown {
  const normalized = monthKey(month.length === 7 ? `${month}-01` : month);
  const monthRecords = state
    ? recordsForMonth(records, normalized).map((r) => derivedRecord(state, r))
    : recordsForMonth(records, normalized);
  const dailyEarnings = monthRecords.map((r) => {
    if (r.dailyEarningOverride !== undefined) {
      return {
        date: r.date,
        basicEarning: Math.max(0, r.dailyEarningOverride - (r.computed.overtimeMinutes / 60) * resolveOtHourlyRate(salaryConfig)),
        otMinutes: r.computed.overtimeMinutes,
        otEarning: (r.computed.overtimeMinutes / 60) * resolveOtHourlyRate(salaryConfig),
        totalEarning: Math.max(0, r.dailyEarningOverride),
        statusTags: r.computed.statusTags,
      };
    }
    if (salaryConfig.weeklyOffPaid && r.computed.statusTags.includes("weekly-off") && !r.punchIn && !r.punchOut) {
      return { date: r.date, basicEarning: salaryConfig.dailyBasicRate, otMinutes: 0, otEarning: 0, totalEarning: salaryConfig.dailyBasicRate, statusTags: r.computed.statusTags };
    }
    return computeDailyEarning(r.date, r.computed, salaryConfig, r.shiftCode === "SUNDAY" && state ? state.sundayJob.payInr : undefined);
  });

  if (state) {
    const days = attendanceDaysForMonth(state, normalized);
    const existing = new Set(monthRecords.map((r) => r.date));
    for (const day of days) {
      if (existing.has(day.date)) continue;
      if (day.holiday?.paid || (day.weeklyOff && salaryConfig.weeklyOffPaid)) {
        const isHoliday = Boolean(day.holiday?.paid);
        dailyEarnings.push({
          date: day.date,
          basicEarning: salaryConfig.dailyBasicRate,
          otMinutes: 0,
          otEarning: 0,
          totalEarning: salaryConfig.dailyBasicRate,
          statusTags: isHoliday ? ["holiday"] : ["weekly-off"],
        });
      }
    }
  }

  const summary = state
    ? summarizeMonth(state, normalized)
    : {
        presentDays: monthRecords.filter((r) => r.computed.statusTags.includes("present")).length,
        halfDays: monthRecords.filter((r) => r.computed.statusTags.includes("half-day")).length,
        paidHolidays: monthRecords.filter((r) => r.computed.statusTags.includes("holiday") && r.holidayPaid).length,
        paidWeeklyOffDays: monthRecords.filter((r) => r.computed.statusTags.includes("weekly-off") && !r.punchIn && salaryConfig.weeklyOffPaid).length,
        paidLeaveDays: monthRecords.filter((r) => r.computed.statusTags.includes("on-leave") && r.leavePaid).length,
        absentDays: monthRecords.filter((r) => r.computed.statusTags.includes("absent")).length,
        overtimeMinutesTotal: monthRecords.reduce((n, r) => n + r.computed.overtimeMinutes, 0),
        workingDaysInMonth: daysInMonth,
        weeklyOffDays: 0,
      };
  return computeMonthlySalary(normalized, dailyEarnings, summary, salaryConfig);
}

export function monthDaysCount(month: string): number {
  return Number(endOfMonthKey(`${month.slice(0, 7)}-01`).slice(8, 10));
}
