import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAttendancePatch, findOpenOvernightRecord } from "./attendance-actions.ts";
import { computeDailyEarning, defaultSalaryConfig } from "./salary-engine.ts";
import { seedHolidays } from "./holidays.ts";
import { defaultShiftHours, DEFAULT_CYCLE_START, DEFAULT_SEQUENCE } from "./shifts.ts";
import { defaultShiftRules } from "./shift-rules.ts";
import { normalizeRecordOverrides } from "./attendance-integration.ts";
import type { AttendanceRecord } from "./attendance-types.ts";

const rules = defaultShiftRules();
const state: any = {
  shift: { cycleStart: DEFAULT_CYCLE_START, sequence: DEFAULT_SEQUENCE, hours: defaultShiftHours(), skipWeekdays: [0], timezone: "Asia/Kolkata" },
  overrides: [],
  sundayJob: { enabled: false, title: "Sunday job", start: "09:00", end: "15:00", payInr: 500, skipDates: [] },
  shiftRules: rules,
  activeShiftRuleId: rules[0]!.id,
  holidays: seedHolidays(),
};
const cfg = defaultSalaryConfig();
const earn = (r: AttendanceRecord) => computeDailyEarning(r.date, r.computed, cfg).totalEarning;
// 2026-10-13 is a Tuesday in the A-shift week (cycle: Sep 21 A, Sep 28 C, Oct 5 B, Oct 12 A)
const D = "2026-10-13";

describe("manual attendance always reaches salary (regression: OT/attendance not counted)", () => {
  it("manual full A shift with OT = ₹585 + ₹292.50", () => {
    const r = applyAttendancePatch({ existing: undefined, date: D, state, patch: { shiftCode: null, punchIn: "06:00", punchOut: "16:00" } });
    assert.equal(r.computed.paidDayFraction, 1);
    assert.equal(r.computed.overtimeMinutes, 120);
    assert.equal(earn(r), 877.5);
  });

  it("punch-in button, then manual punch-out in the dialog keeps OT (stale zeros must not win)", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00" }, manualEdit: false });
    assert.equal(earn(a), 0); // incomplete until punch-out
    const b = applyAttendancePatch({ existing: a, date: D, state, patch: { punchOut: "16:00", workedMinutesOverride: undefined, overtimeMinutesOverride: undefined } });
    assert.equal(b.computed.overtimeMinutes, 120);
    assert.equal(b.computed.workedMinutes, 600);
    assert.equal(earn(b), 877.5);
  });

  it("editing an existing 14:00 punch-out to 16:00 adds OT", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "14:00" }, manualEdit: false });
    assert.equal(earn(a), 585);
    const b = applyAttendancePatch({ existing: a, date: D, state, patch: { punchOut: "16:00" } });
    assert.equal(earn(b), 877.5);
  });

  it("old OT/worked overrides are dropped when punches change, unless retyped", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "16:00", overtimeMinutesOverride: 60 } });
    assert.equal(a.computed.overtimeMinutes, 60);
    const b = applyAttendancePatch({ existing: a, date: D, state, patch: { punchOut: "14:00" } });
    assert.equal(b.computed.overtimeMinutes, 0);
    assert.equal(b.overrides, undefined);
  });

  it("null clears an override back to automatic", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "16:00", overtimeMinutesOverride: 60 } });
    const b = applyAttendancePatch({ existing: a, date: D, state, patch: { overtimeMinutesOverride: null } });
    assert.equal(b.computed.overtimeMinutes, 120);
  });

  it("Absent → Present works: clearing the status override restores pay", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { statusOverride: ["absent"], punchIn: null, punchOut: null } });
    assert.equal(earn(a), 0);
    const b = applyAttendancePatch({ existing: a, date: D, state, patch: { statusOverride: null, punchIn: "06:00", punchOut: "14:00" } });
    assert.equal(earn(b), 585);
    assert.ok(!b.computed.statusTags.includes("absent"));
  });

  it("Half Day override pays half and stays consistent", () => {
    const r = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "10:00", statusOverride: ["half-day"] } });
    assert.equal(r.computed.paidDayFraction, 0.5);
    assert.equal(earn(r), 292.5);
  });

  it("OT tag and OT minutes can never disagree", () => {
    const r = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "14:00", overtimeMinutesOverride: 0 } });
    assert.ok(!r.computed.statusTags.includes("overtime"));
  });

  it("manual records re-derive when rules change (never frozen)", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "16:00", notes: "x" } });
    assert.equal(a.isManuallyAdjusted, true);
    const changed = { ...state, shiftRules: rules.map((r) => (r.code === "A" ? { ...r, halfDayAfterMinutes: 0, gracePeriodMinutes: 0 } : r)) };
    const b = applyAttendancePatch({ existing: a, date: D, state: changed, patch: { punchIn: "06:10" }, manualEdit: false });
    assert.equal(b.computed.paidDayFraction, 0.5); // 10 min late > 0 threshold
  });
});

describe("legacy records saved by older builds are healed", () => {
  it("stale zero OT on a manual record is dropped and re-derived from punches", () => {
    const auto = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "16:00" } });
    const legacy: AttendanceRecord = { ...auto, overrides: undefined, isManuallyAdjusted: true, computed: { ...auto.computed, overtimeMinutes: 0, workedMinutes: 0, statusTags: ["present", "overtime", "manually-adjusted"] } };
    const healed = normalizeRecordOverrides(legacy, rules[0]!, state.holidays, { forceWorkingDay: true });
    assert.equal(healed.computed.overtimeMinutes, 120);
    assert.equal(healed.computed.workedMinutes, 600);
  });
  it("a deliberate legacy Half Day / Absent decision is preserved", () => {
    const auto = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00", punchOut: "14:00" } });
    const legacy: AttendanceRecord = { ...auto, overrides: undefined, isManuallyAdjusted: true, computed: { ...auto.computed, statusTags: ["half-day", "manually-adjusted"], paidDayFraction: 0.5 } };
    const healed = normalizeRecordOverrides(legacy, rules[0]!, state.holidays, { forceWorkingDay: true });
    assert.equal(healed.computed.paidDayFraction, 0.5);
    assert.ok(healed.computed.statusTags.includes("half-day"));
  });
});

describe("overnight C shift punch-out", () => {
  it("punch-out the next morning closes yesterday's open C-shift record", () => {
    const night = "2026-09-29"; // C week
    const a = applyAttendancePatch({ existing: undefined, date: night, state, patch: { punchIn: "22:00" }, manualEdit: false });
    const open = findOpenOvernightRecord({ ...state, attendanceRecords: [a] }, "2026-09-30");
    assert.equal(open?.date, night);
    const closed = applyAttendancePatch({ existing: a, date: night, state, patch: { punchOut: "06:00" }, manualEdit: false });
    assert.equal(closed.computed.workedMinutes, 480);
    assert.equal(earn(closed), 585);
  });
  it("a normal day-shift record is never mistaken for an overnight one", () => {
    const a = applyAttendancePatch({ existing: undefined, date: D, state, patch: { punchIn: "06:00" }, manualEdit: false });
    assert.equal(findOpenOvernightRecord({ ...state, attendanceRecords: [a] }, "2026-10-14"), undefined);
  });
});
