/**
 * Attendance + Salary engine types.
 *
 * These are intentionally kept separate from the existing `types.ts` (study/planner
 * state) so the new attendance/payroll subsystem can be built and unit-tested on its
 * own before it is wired into `AppState` / the zustand store. Nothing here renames or
 * removes anything from the existing app.
 */

/** Tags that can be combined on a single day, e.g. ["present", "late", "overtime"]. */
export type AttendanceStatusTag =
  | "present"
  | "half-day"
  | "absent"
  | "late"
  | "on-leave"
  | "holiday"
  | "weekly-off"
  | "overtime"
  | "missing-punch"
  | "incomplete"
  | "manually-adjusted";

export type HolidayCategory =
  | "national" // Republic Day, Independence Day, Gandhi Jayanti — fixed, mandatory
  | "gazetted" // Central Govt gazetted list (Holi, Diwali, Eid, etc.)
  | "optional" // restricted/optional holidays
  | "company" // employer-specific holiday
  | "custom" // user-added, one-off or recurring
  | "working"; // explicitly marks an otherwise-off day as a working day (overrides weekly-off)

/** A single holiday definition. Either `monthDay` (recurring every year) or a full
 * `date` (a specific year, e.g. a lunar-calendar festival) must be set. */
export interface HolidayDefinition {
  id: string;
  name: string;
  category: HolidayCategory;
  monthDay?: string; // "MM-DD", used when recurringAnnually is true
  date?: string; // "YYYY-MM-DD", used for a specific year's occurrence
  recurringAnnually: boolean;
  paid: boolean;
  description?: string;
  enabled: boolean;
  /** false for lunar/tithi-based festivals whose exact date can shift by a day
   * depending on regional almanac / moon sighting — surface this in the UI so the
   * user double-checks before relying on it for payroll. */
  verified: boolean;
  source: "seed-national" | "seed-gazetted" | "seed-restricted" | "custom";
}

export interface ShiftRule {
  id: string;
  /** Optional shift identity used by the automatic roster predictor. */
  code?: "A" | "B" | "C" | "SUNDAY";
  name: string;
  /** "HH:MM" 24h, local time */
  shiftStart: string;
  shiftEnd: string;
  overnight: boolean;
  /** Minutes after shiftStart within which a late punch-in is tolerated with no "late" tag. */
  gracePeriodMinutes: number;
  /** Minutes after shiftStart beyond which the day is marked half-day instead of present. */
  halfDayAfterMinutes: number;
  /** Normal punch-out window — punching out inside it is a clean end of shift. */
  punchOutWindowStart: string;
  punchOutWindowEnd: string;
  /** Overtime starts accruing once the worker is still clocked in this many minutes
   * after punchOutWindowEnd (0 = OT starts immediately after the window closes). */
  otStartsAfterMinutes: number;
  /** Overtime is capped here regardless of how long the person actually stayed. */
  maxOvertimeMinutes: number;
  /** Minutes that count as one full standard working day (for reference/analytics). */
  standardWorkMinutes: number;
  /** 0 = Sunday ... 6 = Saturday */
  weeklyOffWeekdays: number[];
}

export interface AttendanceInput {
  date: string; // YYYY-MM-DD
  shiftRuleId: string;
  punchIn: string | null; // "HH:MM" or null if not punched
  punchOut: string | null;
  isHoliday: boolean;
  holidayPaid: boolean;
  holidayName?: string;
  isWeeklyOff: boolean;
  isLeave: boolean;
  leavePaid: boolean;
}

export interface AttendanceComputation {
  statusTags: AttendanceStatusTag[];
  workedMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  /** Fraction of the daily basic rate this day earns: 0, 0.5, or 1. */
  paidDayFraction: number;
  notes: string[];
}

/**
 * Explicit human overrides. These are the ONLY manual values stored on a record;
 * everything else is always re-derived from punches + rules. A missing key means
 * "automatic". Keeping overrides separate from `computed` is what stops stale
 * numbers from silently beating fresh punches (the "OT not counted" bug).
 */
export interface AttendanceOverrides {
  statusTags?: AttendanceStatusTag[];
  workedMinutes?: number;
  overtimeMinutes?: number;
  paidDayFraction?: number;
}

/** A manual correction applied on top of (or instead of) the automatic computation. */
export interface AttendanceManualEdit {
  at: string; // ISO timestamp
  field: string;
  from: string;
  to: string;
  reason: string;
}

export interface AttendanceRecord {
  id: string;
  date: string;
  /** Predicted/selected shift for this specific date. */
  shiftCode: "A" | "B" | "C" | "SUNDAY" | null;
  shiftRuleId: string;
  punchIn: string | null;
  punchOut: string | null;
  isHoliday: boolean;
  holidayPaid: boolean;
  holidayName?: string;
  isWeeklyOff: boolean;
  isLeave: boolean;
  leavePaid: boolean;
  /** Result of computeAttendance(), or a manually overridden version of it. */
  computed: AttendanceComputation;
  /** First automatic values retained when a human overrides the record. */
  original?: {
    punchIn: string | null;
    punchOut: string | null;
    shiftCode: "A" | "B" | "C" | "SUNDAY" | null;
    computed: AttendanceComputation;
  };
  /** Explicit manual overrides (see AttendanceOverrides). Absent/empty = fully automatic. */
  overrides?: AttendanceOverrides;
  /** Optional explicit daily earning override; monthly salary uses it when set. */
  dailyEarningOverride?: number;
  /** true once a human has edited any field away from what the engine produced. */
  isManuallyAdjusted: boolean;
  notes: string;
  history: AttendanceManualEdit[];
}

export type DeductionBase = "basic" | "gross" | "custom";
export type DeductionMode = "fixed" | "percent";

export interface ConfigurableDeduction {
  id: string;
  name: string;
  enabled: boolean;
  mode: DeductionMode;
  /** Rupees if mode is "fixed", percentage points (e.g. 12 for 12%) if "percent". */
  amount: number;
  base: DeductionBase;
  customBaseAmount?: number;
}

export interface SalaryConfig {
  dailyBasicRate: number;
  monthlyBasicSalary: number;
  standardWorkingDaysPerMonth: number;
  standardWorkHoursPerDay: number;
  otHoursAllowedPerDay: number;
  /** ₹ per overtime hour. */
  otHourlyRate: number;
  otRateMethod: "fixed-hourly" | "half-day-basic";
  epf: ConfigurableDeduction;
  esi: ConfigurableDeduction;
  canteen: ConfigurableDeduction;
  lwf: ConfigurableDeduction;
  /** Whether scheduled weekly-off days (e.g. Sunday) earn the daily basic rate when not worked. */
  weeklyOffPaid: boolean;
  otherDeductions: ConfigurableDeduction[];
}

export interface DailyEarning {
  date: string;
  basicEarning: number;
  otMinutes: number;
  otEarning: number;
  totalEarning: number;
  statusTags: AttendanceStatusTag[];
}

export interface DeductionResult {
  id: string;
  name: string;
  enabled: boolean;
  base: number;
  amount: number;
  explanation: string;
}

export interface SalaryHistoryRecord {
  month: string;
  savedAt: string;
  breakdown: MonthlySalaryBreakdown;
  salaryConfig: SalaryConfig;
  shiftRules: ShiftRule[];
}

export interface MonthlySalaryBreakdown {
  month: string; // YYYY-MM
  workingDaysInMonth: number;
  presentDays: number;
  halfDays: number;
  paidHolidays: number;
  paidWeeklyOffDays?: number;
  paidLeaveDays: number;
  absentDays: number;
  overtimeMinutesTotal: number;
  earnedBasic: number;
  otEarnings: number;
  grossEarnings: number;
  deductions: DeductionResult[];
  totalDeductions: number;
  netSalary: number;
  calcTrail: string[];
}
