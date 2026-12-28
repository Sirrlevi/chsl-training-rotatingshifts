import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeAttendance } from "./attendance-engine.ts";
import { computeDailyEarning, computeMonthlySalary, defaultSalaryConfig } from "./salary-engine.ts";
import { defaultShiftRule } from "./shift-rules.ts";
import type { AttendanceInput } from "./attendance-types.ts";
import type { MonthlyAttendanceSummary } from "./salary-engine.ts";

const rule = defaultShiftRule();
const salaryConfig = defaultSalaryConfig();

describe("computeDailyEarning", () => {
  it("a full present day earns exactly the configured daily basic rate", () => {
    const input: AttendanceInput = {
      date: "2026-09-01",
      shiftRuleId: rule.id,
      punchIn: "06:00",
      punchOut: "14:10",
      isHoliday: false,
      holidayPaid: false,
      isWeeklyOff: false,
      isLeave: false,
      leavePaid: false,
    };
    const computed = computeAttendance(input, rule);
    const earning = computeDailyEarning(input.date, computed, salaryConfig);
    assert.equal(earning.basicEarning, 585);
    assert.equal(earning.otEarning, 0); // 14:10 punch-out is late, not overtime (strict full-block rule)
  });

  it("2 hours of overtime pays ~₹292.50, matching the spec's example", () => {
    const input: AttendanceInput = {
      date: "2026-09-01",
      shiftRuleId: rule.id,
      punchIn: "06:00",
      punchOut: "17:00", // well past the window, OT caps at 120m
      isHoliday: false,
      holidayPaid: false,
      isWeeklyOff: false,
      isLeave: false,
      leavePaid: false,
    };
    const computed = computeAttendance(input, rule);
    const earning = computeDailyEarning(input.date, computed, salaryConfig);
    assert.equal(earning.otMinutes, 120);
    assert.equal(earning.otEarning, 292.5);
    assert.equal(earning.totalEarning, 585 + 292.5);
  });

  it("a half day earns half the daily basic rate, no OT", () => {
    const input: AttendanceInput = {
      date: "2026-09-01",
      shiftRuleId: rule.id,
      punchIn: "06:20",
      punchOut: "14:10",
      isHoliday: false,
      holidayPaid: false,
      isWeeklyOff: false,
      isLeave: false,
      leavePaid: false,
    };
    const computed = computeAttendance(input, rule);
    const earning = computeDailyEarning(input.date, computed, salaryConfig);
    assert.equal(earning.basicEarning, 292.5);
  });

  it("an absent day earns nothing", () => {
    const input: AttendanceInput = {
      date: "2026-09-01",
      shiftRuleId: rule.id,
      punchIn: null,
      punchOut: null,
      isHoliday: false,
      holidayPaid: false,
      isWeeklyOff: false,
      isLeave: false,
      leavePaid: false,
    };
    const computed = computeAttendance(input, rule);
    const earning = computeDailyEarning(input.date, computed, salaryConfig);
    assert.equal(earning.totalEarning, 0);
  });
});

describe("computeMonthlySalary — matches the spec's reference figures for a full month", () => {
  it("26 full working days at ₹585/day gives ~₹15,210 basic, ~₹1,800 EPF, ~₹119 ESI", () => {
    const dailyEarnings = Array.from({ length: 26 }, (_, i) => ({
      date: `2026-09-${String(i + 1).padStart(2, "0")}`,
      basicEarning: 585,
      otMinutes: 0,
      otEarning: 0,
      totalEarning: 585,
      statusTags: ["present" as const],
    }));
    const summary: MonthlyAttendanceSummary = {
      presentDays: 26,
      halfDays: 0,
      paidHolidays: 0,
      paidLeaveDays: 0,
      absentDays: 0,
      overtimeMinutesTotal: 0,
      workingDaysInMonth: 26,
    };
    const result = computeMonthlySalary("2026-09", dailyEarnings, summary, salaryConfig);

    assert.equal(result.earnedBasic, 15210); // 585 * 26
    assert.equal(result.grossEarnings, 15210);

    const epf = result.deductions.find((d) => d.id === "epf")!;
    assert.equal(epf.amount, 1825.2); // 12% of 15210 — close to the ~₹1,800 reference

    const esi = result.deductions.find((d) => d.id === "esi")!;
    assert.equal(esi.amount, 114.08); // 0.75% of gross — close to the ~₹119 reference

    const canteen = result.deductions.find((d) => d.id === "canteen")!;
    assert.equal(canteen.amount, 255);

    const lwf = result.deductions.find((d) => d.id === "lwf")!;
    assert.equal(lwf.amount, 30.42); // 0.20% of basic — close to the ~₹32 reference

    assert.equal(result.totalDeductions, round2(1825.2 + 114.08 + 255 + 30.42));
    assert.equal(result.netSalary, round2(result.grossEarnings - result.totalDeductions));
    assert.ok(result.calcTrail.length > 0);
  });

  it("a disabled deduction contributes zero and is clearly marked disabled", () => {
    const config = defaultSalaryConfig();
    config.esi = { ...config.esi, enabled: false };
    const dailyEarnings = [{ date: "2026-09-01", basicEarning: 585, otMinutes: 0, otEarning: 0, totalEarning: 585, statusTags: ["present" as const] }];
    const summary: MonthlyAttendanceSummary = {
      presentDays: 1,
      halfDays: 0,
      paidHolidays: 0,
      paidLeaveDays: 0,
      absentDays: 0,
      overtimeMinutesTotal: 0,
      workingDaysInMonth: 1,
    };
    const result = computeMonthlySalary("2026-09", dailyEarnings, summary, config);
    const esi = result.deductions.find((d) => d.id === "esi")!;
    assert.equal(esi.enabled, false);
    assert.equal(esi.amount, 0);
  });
});

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}


describe("strict OT compensation", () => {
  it("does not pay partial OT minutes", async () => {
    const { computeAttendance } = await import("./attendance-engine.ts");
    const { defaultShiftRule } = await import("./shift-rules.ts");
    const rule = defaultShiftRule();
    const input = { date: "2026-09-23", shiftRuleId: rule.id, punchIn: "06:00", punchOut: "14:10", isHoliday: false, holidayPaid: false, isWeeklyOff: false, isLeave: false, leavePaid: false };
    const computed = computeAttendance(input, rule);
    const earning = computeDailyEarning(input.date, computed, defaultSalaryConfig());
    assert.equal(computed.overtimeMinutes, 0);
    assert.equal(earning.otEarning, 0);
    assert.equal(earning.totalEarning, 585);
  });

  it("pays exactly the configured full 2-hour OT block", async () => {
    const { computeAttendance } = await import("./attendance-engine.ts");
    const { defaultShiftRule } = await import("./shift-rules.ts");
    const rule = defaultShiftRule();
    const input = { date: "2026-09-23", shiftRuleId: rule.id, punchIn: "06:00", punchOut: "16:00", isHoliday: false, holidayPaid: false, isWeeklyOff: false, isLeave: false, leavePaid: false };
    const computed = computeAttendance(input, rule);
    const earning = computeDailyEarning(input.date, computed, defaultSalaryConfig());
    assert.equal(computed.overtimeMinutes, 120);
    assert.equal(earning.otEarning, 292.5);
    assert.equal(earning.totalEarning, 877.5);
  });
});
