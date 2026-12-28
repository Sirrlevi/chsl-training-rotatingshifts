import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAttendanceRecord,
  clearManualAdjustment,
  markManuallyAdjusted,
  recalculateAttendanceRecord,
  resolveDayContext,
} from "./attendance-integration.ts";
import { seedNationalHolidays } from "./holidays.ts";
import { defaultShiftRule } from "./shift-rules.ts";
import type { HolidayDefinition } from "./attendance-types.ts";

const rule = defaultShiftRule(); // weekly off = Sunday (0)
const holidays = seedNationalHolidays();

describe("resolveDayContext", () => {
  it("Republic Day resolves as a paid holiday, not a weekly off, even if it lands on a Sunday", () => {
    // 2031-01-26 is a Sunday.
    const ctx = resolveDayContext("2031-01-26", rule, holidays);
    assert.equal(ctx.isHoliday, true);
    assert.equal(ctx.isWeeklyOff, false);
    assert.equal(ctx.holidayName, "Republic Day");
  });

  it("an ordinary Sunday is a weekly off", () => {
    const ctx = resolveDayContext("2026-09-20", rule, holidays); // a Sunday
    assert.equal(ctx.isWeeklyOff, true);
    assert.equal(ctx.isHoliday, false);
  });

  it("a 'working' category holiday cancels the weekly off instead of stacking", () => {
    const workingSunday: HolidayDefinition = {
      id: "wh1",
      name: "Mandatory Sunday shift",
      category: "working",
      monthDay: "09-20",
      recurringAnnually: true,
      paid: true,
      enabled: true,
      verified: true,
      source: "custom",
    };
    const ctx = resolveDayContext("2026-09-20", rule, [workingSunday]);
    assert.equal(ctx.isHoliday, false);
    assert.equal(ctx.isWeeklyOff, false);
  });

  it("an ordinary weekday is neither", () => {
    const ctx = resolveDayContext("2026-09-22", rule, holidays); // Tuesday
    assert.equal(ctx.isHoliday, false);
    assert.equal(ctx.isWeeklyOff, false);
  });
});

describe("buildAttendanceRecord", () => {
  it("builds a full present day from punches on an ordinary weekday", () => {
    const record = buildAttendanceRecord({ date: "2026-09-22", punchIn: "06:00", punchOut: "14:10" }, rule, holidays);
    assert.deepEqual(record.computed.statusTags, ["present"]);
    assert.equal(record.isManuallyAdjusted, false);
    assert.equal(record.history.length, 0);
  });

  it("auto-detects a holiday from the seed list with no punches needed", () => {
    const record = buildAttendanceRecord({ date: "2031-01-26", punchIn: null, punchOut: null }, rule, holidays);
    assert.equal(record.isHoliday, true);
    assert.deepEqual(record.computed.statusTags, ["holiday"]);
  });

  it("an explicit leave flag is respected over an ordinary working day", () => {
    const record = buildAttendanceRecord({ date: "2026-09-22", punchIn: null, punchOut: null, isLeave: true, leavePaid: true }, rule, holidays);
    assert.deepEqual(record.computed.statusTags, ["on-leave"]);
  });
});

describe("markManuallyAdjusted / clearManualAdjustment", () => {
  it("manual edit adds history, flips the flag, and tags manually-adjusted", () => {
    const auto = buildAttendanceRecord({ date: "2026-09-22", punchIn: "06:20", punchOut: "14:10" }, rule, holidays);
    assert.deepEqual(auto.computed.statusTags, ["half-day"]);

    const corrected = { ...auto, computed: { ...auto.computed, statusTags: ["present" as const], paidDayFraction: 1 } };
    const manual = markManuallyAdjusted(
      corrected,
      [{ field: "status", from: "half-day", to: "present" }],
      "Punch device was down; guard confirmed on-time arrival",
    );
    assert.equal(manual.isManuallyAdjusted, true);
    assert.ok(manual.computed.statusTags.includes("manually-adjusted"));
    assert.equal(manual.history.length, 1);
    assert.equal(manual.history[0]?.reason, "Punch device was down; guard confirmed on-time arrival");
  });

  it("recalculateAttendanceRecord re-derives from punches and keeps only explicit overrides", () => {
    const auto = buildAttendanceRecord({ date: "2026-09-22", punchIn: "06:20", punchOut: "14:10" }, rule, holidays);
    const manual = { ...auto, isManuallyAdjusted: true, overrides: { statusTags: ["present" as const] } };
    const recalced = recalculateAttendanceRecord(manual, rule, holidays);
    assert.deepEqual(recalced.computed.statusTags.filter((t) => t !== "manually-adjusted"), ["present"]);
    assert.equal(recalced.computed.paidDayFraction, 1);
    // stale numbers can never win over fresh punches
    const stale = recalculateAttendanceRecord({ ...recalced, punchOut: "16:00", computed: { ...recalced.computed, overtimeMinutes: 0 } }, rule, holidays);
    assert.equal(stale.computed.overtimeMinutes, 120);
  });

  it("clearManualAdjustment goes back to the automatic result", () => {
    const auto = buildAttendanceRecord({ date: "2026-09-22", punchIn: "06:20", punchOut: "14:10" }, rule, holidays);
    const manual = markManuallyAdjusted(
      { ...auto, overrides: { statusTags: ["present" as const] }, computed: { ...auto.computed, statusTags: ["present" as const], paidDayFraction: 1 } },
      [{ field: "status", from: "half-day", to: "present" }],
      "test",
    );
    const cleared = clearManualAdjustment(manual, rule, holidays);
    assert.equal(cleared.isManuallyAdjusted, false);
    assert.deepEqual(cleared.computed.statusTags, ["half-day"]);
    // History is kept even after clearing — it's an audit trail, not undo.
    assert.equal(cleared.history.length, 1);
  });
});
