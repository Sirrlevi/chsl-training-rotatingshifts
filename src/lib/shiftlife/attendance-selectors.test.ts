import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAttendanceRecord } from "./attendance-integration.ts";
import { seedHolidays } from "./holidays.ts";
import { defaultSalaryConfig } from "./salary-engine.ts";
import { attendanceDaysForMonth, computeMonthlySalaryFromRecords, recordsForMonth, summarizeMonth } from "./attendance-selectors.ts";
import { defaultShiftRules } from "./shift-rules.ts";

const rule = defaultShiftRules()[0]!;
const holidays = seedHolidays();
const salaryConfig = defaultSalaryConfig();

function buildSeptember2026() {
  const records = [];
  for (let d = 1; d <= 30; d++) {
    const date = `2026-09-${String(d).padStart(2, "0")}`;
    const isSunday = [6, 13, 20, 27].includes(d);
    records.push(buildAttendanceRecord({ date, punchIn: isSunday ? null : "06:00", punchOut: isSunday ? null : "14:10" }, rule, holidays));
  }
  return records;
}

describe("canonical monthly dates", () => {
  it("produces 30 unique September 2026 dates with correct weekdays", () => {
    const state: any = {
      shift: { cycleStart: "2026-09-21", sequence: ["A", "C", "B"], hours: { A: { start: "06:00", end: "14:00", overnight: false }, B: { start: "14:00", end: "22:00", overnight: false }, C: { start: "22:00", end: "06:00", overnight: true } }, skipWeekdays: [0] },
      overrides: [], sundayJob: { enabled: false, title: "Sunday job", start: "09:00", end: "15:00", payInr: 500, skipDates: [] }, holidays: seedHolidays(), attendanceRecords: []
    };
    const days = attendanceDaysForMonth(state, "2026-09");
    assert.equal(days.length, 30);
    assert.equal(new Set(days.map((d) => d.date)).size, 30);
    assert.equal(days[0]?.date, "2026-09-01");
    assert.equal(days[0]?.predictedShift.date, "2026-09-01");
    assert.equal(days[19]?.date, "2026-09-20");
    assert.equal(days[19]?.weeklyOff, true);
    assert.equal(days[29]?.date, "2026-09-30");
  });
});

describe("recordsForMonth", () => {
  it("filters to the given month and sorts by canonical date", () => {
    const filtered = recordsForMonth(buildSeptember2026(), "2026-09");
    assert.equal(filtered.length, 30);
    assert.equal(filtered[0]?.date, "2026-09-01");
    assert.equal(filtered[29]?.date, "2026-09-30");
  });
});

describe("summarizeMonth", () => {
  it("counts calendar working days after weekly offs and seeded holidays", () => {
    const state: any = {
      shift: { cycleStart: "2026-09-21", sequence: ["A", "C", "B"], hours: { A: { start: "06:00", end: "14:00", overnight: false }, B: { start: "14:00", end: "22:00", overnight: false }, C: { start: "22:00", end: "06:00", overnight: true } }, skipWeekdays: [0] },
      overrides: [], sundayJob: { enabled: false, title: "Sunday job", start: "09:00", end: "15:00", payInr: 500, skipDates: [] }, holidays: seedHolidays(), attendanceRecords: buildSeptember2026()
    };
    const summary = summarizeMonth(state, "2026-09");
    assert.equal(summary.presentDays, 26);
    assert.equal(summary.absentDays, 0);
    assert.equal(summary.workingDaysInMonth, 25);
    assert.equal(summary.weeklyOffDays, 4);
    assert.equal(summary.paidHolidays, 1);
  });
});

describe("computeMonthlySalaryFromRecords", () => {
  it("keeps daily earnings intact and calculates deductions at monthly level", () => {
    const records = buildSeptember2026();
    const result = computeMonthlySalaryFromRecords("2026-09", records, 30, salaryConfig);
    assert.equal(result.presentDays, 26);
    assert.equal(result.earnedBasic, 585 * 26);
    assert.ok(result.netSalary < result.grossEarnings);
    assert.ok(result.calcTrail.some((x) => x.includes("EPF")));
  });
});


it("paid weekly-off policy adds each scheduled weekly off once to salary", () => {
  const state: any = {
    shift: { cycleStart: "2026-09-21", sequence: ["A", "C", "B"], hours: { A: { start: "06:00", end: "14:00", overnight: false }, B: { start: "14:00", end: "22:00", overnight: false }, C: { start: "22:00", end: "06:00", overnight: true } }, skipWeekdays: [0] },
    overrides: [], sundayJob: { enabled: false, title: "Sunday job", start: "09:00", end: "15:00", payInr: 500, skipDates: [] }, holidays: seedHolidays(), attendanceRecords: [], salaryConfig: { ...salaryConfig, weeklyOffPaid: true },
  };
  const summary = summarizeMonth(state, "2026-09");
  assert.equal(summary.paidWeeklyOffDays, summary.weeklyOffDays);
  const breakdown = computeMonthlySalaryFromRecords("2026-09", [], 30, state.salaryConfig, state);
  assert.equal(breakdown.earnedBasic, (summary.paidWeeklyOffDays! + 1) * state.salaryConfig.dailyBasicRate);
});
