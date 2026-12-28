import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDaysKey, daysBetween, isLeapYear, weekdayKey } from "./time.ts";
import {
  assignedKind,
  consecutiveNightShifts,
  cycleShiftAt,
  DEFAULT_CYCLE_START,
  defaultShiftHours,
  isSundayJobActive,
  resolveShift,
  workIntervalsOnDate,
  workdayOffset,
} from "./shifts.ts";
import type { ShiftOverride, ShiftSettings, SundayJobConfig } from "./types.ts";

const shift: ShiftSettings = {
  cycleStart: DEFAULT_CYCLE_START,
  sequence: ["A", "C", "B"],
  hours: defaultShiftHours(),
  skipWeekdays: [0],
  timezone: "Asia/Kolkata",
  commuteMinutes: 40,
  prepMinutes: 30,
  bufferMinutes: 10,
  mealBreakfast: "08:00",
  mealLunch: "14:30",
  mealDinner: "20:30",
  mealMinutes: 25,
};

const sunday: SundayJobConfig = {
  enabled: true,
  title: "Sunday job",
  start: "09:00",
  end: "15:00",
  payInr: 500,
  skipDates: [],
};

describe("calendar arithmetic", () => {
  it("crosses month and year", () => {
    assert.equal(addDaysKey("2026-09-30", 1), "2026-10-01");
    assert.equal(addDaysKey("2026-12-31", 1), "2027-01-01");
    assert.equal(daysBetween("2026-09-21", "2026-09-24"), 3);
  });
  it("handles leap day 2028", () => {
    assert.equal(isLeapYear(2028), true);
    assert.equal(addDaysKey("2028-02-28", 1), "2028-02-29");
    assert.equal(addDaysKey("2028-02-29", 1), "2028-03-01");
  });
});

describe("weekly cycle from Monday 21 Sep 2026 = A", () => {
  const seq: ("A" | "B" | "C")[] = ["A", "C", "B"];
  it("keeps the same shift all week, then rotates A then C then B", () => {
    for (const d of ["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-09-25", "2026-09-26"]) {
      assert.equal(cycleShiftAt(d, DEFAULT_CYCLE_START, seq, [0]), "A", d);
    }
    for (const d of ["2026-09-28", "2026-09-29", "2026-10-03"]) {
      assert.equal(cycleShiftAt(d, DEFAULT_CYCLE_START, seq, [0]), "C", d);
    }
    assert.equal(cycleShiftAt("2026-10-05", DEFAULT_CYCLE_START, seq, [0]), "B");
    assert.equal(cycleShiftAt("2026-10-12", DEFAULT_CYCLE_START, seq, [0]), "A");
  });
  it("Sunday is off by default and the rotation changes on Monday", () => {
    assert.equal(weekdayKey("2026-09-27"), 0);
    assert.equal(cycleShiftAt("2026-09-27", DEFAULT_CYCLE_START, seq, [0]), null);
    assert.equal(cycleShiftAt("2026-09-26", DEFAULT_CYCLE_START, seq, [0]), "A");
    assert.equal(cycleShiftAt("2026-09-28", DEFAULT_CYCLE_START, seq, [0]), "C");
  });
  it("works for weeks before the cycle start", () => {
    assert.equal(cycleShiftAt("2026-09-19", DEFAULT_CYCLE_START, seq, [0]), "B");
    assert.equal(cycleShiftAt("2026-09-14", DEFAULT_CYCLE_START, seq, [0]), "B");
  });
  it("a mid-week cycle start still rotates on Mondays", () => {
    assert.equal(cycleShiftAt("2026-09-24", "2026-09-23", seq, [0]), "A");
    assert.equal(cycleShiftAt("2026-09-26", "2026-09-23", seq, [0]), "A");
    assert.equal(cycleShiftAt("2026-09-28", "2026-09-23", seq, [0]), "C");
  });
  it("workdayOffset still counts factory workdays", () => {
    assert.equal(workdayOffset(DEFAULT_CYCLE_START, "2026-09-26", [0]), 5);
  });
});

describe("overnight C", () => {
  it("occupies evening of start date and morning of next", () => {
    const hours = defaultShiftHours();
    assert.equal(hours.C.overnight, true);
    const c = resolveShift("2026-09-29", shift, [], sunday);
    assert.equal(c.code, "C");
    assert.equal(c.overnight, true);
    assert.equal(c.endDate, "2026-09-30");
    const onTue = workIntervalsOnDate("2026-09-29", shift, [], sunday);
    const onWed = workIntervalsOnDate("2026-09-30", shift, [], sunday);
    assert.ok(onTue.some((w) => w.start === "22:00" && w.end === "24:00"));
    assert.ok(onWed.some((w) => w.start === "00:00" && w.end === "06:00"));
  });
});

describe("overrides", () => {
  it("single-date leave does not change the next day", () => {
    const ov: ShiftOverride[] = [
      { id: "1", date: "2026-09-22", kind: "LEAVE", scope: "single", note: "leave", createdAt: "" },
    ];
    assert.equal(assignedKind("2026-09-22", shift, ov).kind, "LEAVE");
    assert.equal(assignedKind("2026-09-23", shift, ov).kind, "A");
    assert.equal(assignedKind("2026-09-24", shift, ov).kind, "A");
  });
  it("reset-future restarts sequence from that date", () => {
    const ov: ShiftOverride[] = [
      { id: "2", date: "2026-09-24", kind: "C", scope: "reset-future", note: "swap", createdAt: "" },
    ];
    assert.equal(assignedKind("2026-09-23", shift, ov).kind, "A");
    assert.equal(assignedKind("2026-09-24", shift, ov).kind, "C");
    assert.equal(assignedKind("2026-09-26", shift, ov).kind, "C");
    assert.equal(assignedKind("2026-09-28", shift, ov).kind, "B");
    assert.equal(assignedKind("2026-10-05", shift, ov).kind, "A");
  });
});

describe("sunday job", () => {
  it("is active on Sunday when enabled", () => {
    assert.equal(isSundayJobActive("2026-09-20", sunday), true);
    assert.equal(isSundayJobActive("2026-09-21", sunday), false);
    const r = resolveShift("2026-09-20", shift, [], sunday);
    assert.equal(r.sundayJob, true);
    assert.equal(r.kind, "OFF");
  });
});

describe("consecutive nights", () => {
  it("counts the nights of a C week (Sunday off breaks the run)", () => {
    assert.equal(consecutiveNightShifts("2026-09-29", shift, [], sunday), 2);
    assert.equal(consecutiveNightShifts("2026-10-03", shift, [], sunday), 6);
    assert.equal(consecutiveNightShifts("2026-09-22", shift, [], sunday), 0);
  });
});
