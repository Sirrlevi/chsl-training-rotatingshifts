import { OT_BLOCK_MINUTES } from "./engine-utils.ts";
import type {
  AttendanceComputation,
  ConfigurableDeduction,
  DailyEarning,
  DeductionResult,
  MonthlySalaryBreakdown,
  SalaryConfig,
} from "./attendance-types.ts";

/** Default salary configuration seeded from the numbers given in the spec.
 * Every one of these is meant to be edited from Settings — nothing downstream
 * hard-codes ₹585, 12%, etc.; they all flow from this object. */
export function defaultSalaryConfig(): SalaryConfig {
  return {
    dailyBasicRate: 585,
    monthlyBasicSalary: 15221,
    standardWorkingDaysPerMonth: 26,
    standardWorkHoursPerDay: 8,
    otHoursAllowedPerDay: 2,
    // ~₹292.50 for a full 2h OT day, i.e. dailyBasicRate / 4 per hour.
    otHourlyRate: 146.25,
    otRateMethod: "half-day-basic",
    epf: { id: "epf", name: "EPF", enabled: true, mode: "percent", amount: 12, base: "basic" },
    esi: { id: "esi", name: "ESI", enabled: true, mode: "percent", amount: 0.75, base: "gross" },
    canteen: { id: "canteen", name: "Canteen", enabled: true, mode: "fixed", amount: 255, base: "custom" },
    lwf: { id: "lwf", name: "LWF", enabled: true, mode: "percent", amount: 0.2, base: "basic" },
    weeklyOffPaid: false,
    otherDeductions: [],
  };
}

export function computeDailyEarning(date: string, computed: AttendanceComputation, config: SalaryConfig, dailyRateOverride?: number): DailyEarning {
  const dailyRate = dailyRateOverride ?? config.dailyBasicRate;
  const basicEarning = round2(dailyRate * computed.paidDayFraction);
  // Pay exactly the OT minutes the attendance record carries (auto = 0 or one full block;
  // a manual override can be partial). Capped at the payroll OT block.
  const otMinutes = Math.min(OT_BLOCK_MINUTES, Math.max(0, Math.round(computed.overtimeMinutes)));
  const otHourlyRate = config.otRateMethod === "half-day-basic" ? dailyRate / 4 : resolveOtHourlyRate(config);
  const otEarning = round2((otMinutes / 60) * otHourlyRate);
  return {
    date,
    basicEarning,
    otMinutes,
    otEarning,
    totalEarning: round2(basicEarning + otEarning),
    statusTags: computed.statusTags,
  };
}

function resolveDeductionBase(
  deduction: ConfigurableDeduction,
  bases: { earnedBasic: number; grossEarnings: number },
): number {
  switch (deduction.base) {
    case "basic":
      return bases.earnedBasic;
    case "gross":
      return bases.grossEarnings;
    case "custom":
      return deduction.customBaseAmount ?? 0;
  }
}

function computeDeduction(
  deduction: ConfigurableDeduction,
  bases: { earnedBasic: number; grossEarnings: number },
): DeductionResult {
  const base = resolveDeductionBase(deduction, bases);
  if (!deduction.enabled) {
    return { id: deduction.id, name: deduction.name, enabled: false, base, amount: 0, explanation: `${deduction.name} disabled.` };
  }
  if (deduction.mode === "fixed") {
    return {
      id: deduction.id,
      name: deduction.name,
      enabled: true,
      base,
      amount: round2(deduction.amount),
      explanation: `${deduction.name}: fixed ₹${round2(deduction.amount)}.`,
    };
  }
  const amount = round2((base * deduction.amount) / 100);
  const baseLabel = deduction.base === "basic" ? "earned basic" : deduction.base === "gross" ? "gross earnings" : "configured base";
  return {
    id: deduction.id,
    name: deduction.name,
    enabled: true,
    base,
    amount,
    explanation: `${deduction.name}: ${deduction.amount}% of ${baseLabel} (₹${round2(base)}) = ₹${amount}.`,
  };
}

export interface MonthlyAttendanceSummary {
  presentDays: number;
  halfDays: number;
  paidHolidays: number;
  paidWeeklyOffDays?: number;
  paidLeaveDays: number;
  absentDays: number;
  overtimeMinutesTotal: number;
  workingDaysInMonth: number;
}

export function computeMonthlySalary(
  month: string,
  dailyEarnings: DailyEarning[],
  summary: MonthlyAttendanceSummary,
  config: SalaryConfig,
): MonthlySalaryBreakdown {
  const earnedBasic = round2(dailyEarnings.reduce((sum, d) => sum + d.basicEarning, 0));
  const otEarnings = round2(dailyEarnings.reduce((sum, d) => sum + d.otEarning, 0));
  const grossEarnings = round2(earnedBasic + otEarnings);

  const bases = { earnedBasic, grossEarnings };
  const deductions: DeductionResult[] = [
    computeDeduction(config.epf, bases),
    computeDeduction(config.esi, bases),
    computeDeduction({ ...config.canteen, enabled: config.canteen.enabled && grossEarnings > 0 }, bases),
    computeDeduction(config.lwf, bases),
    ...config.otherDeductions.map((d) => computeDeduction(d, bases)),
  ];
  const totalDeductions = round2(deductions.reduce((sum, d) => sum + d.amount, 0));
  const netSalary = round2(grossEarnings - totalDeductions);

  const calcTrail = [
    `Earned basic: ${dailyEarnings.length} day(s) at up to ₹${config.dailyBasicRate}/day → ₹${earnedBasic}.`,
    `Overtime: ${summary.overtimeMinutesTotal}m total at ₹${resolveOtHourlyRate(config)}/hr (${config.otRateMethod}) → ₹${otEarnings}.`,
    `Gross earnings = ₹${earnedBasic} + ₹${otEarnings} = ₹${grossEarnings}.`,
    ...deductions.map((d) => d.explanation),
    `Total deductions = ₹${totalDeductions}.`,
    `Net salary = ₹${grossEarnings} − ₹${totalDeductions} = ₹${netSalary}.`,
  ];

  return {
    month,
    workingDaysInMonth: summary.workingDaysInMonth,
    presentDays: summary.presentDays,
    halfDays: summary.halfDays,
    paidHolidays: summary.paidHolidays,
    paidWeeklyOffDays: summary.paidWeeklyOffDays ?? 0,
    paidLeaveDays: summary.paidLeaveDays,
    absentDays: summary.absentDays,
    overtimeMinutesTotal: summary.overtimeMinutesTotal,
    earnedBasic,
    otEarnings,
    grossEarnings,
    deductions,
    totalDeductions,
    netSalary,
    calcTrail,
  };
}

export function resolveOtHourlyRate(config: SalaryConfig): number {
  return config.otRateMethod === "half-day-basic" ? config.dailyBasicRate / 4 : Math.max(0, config.otHourlyRate);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
