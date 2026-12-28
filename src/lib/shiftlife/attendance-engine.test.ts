import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyManualAttendance, computeAttendance, suggestPunchTimesForStatus } from "./attendance-engine.ts";
import { defaultShiftRule, makeShiftRule } from "./shift-rules.ts";
import type { AttendanceInput } from "./attendance-types.ts";

const rule = defaultShiftRule();

function baseInput(overrides: Partial<AttendanceInput> = {}): AttendanceInput {
  return {
    date: "2026-09-22",
    shiftRuleId: rule.id,
    punchIn: null,
    punchOut: null,
    isHoliday: false,
    holidayPaid: false,
    isWeeklyOff: false,
    isLeave: false,
    leavePaid: false,
    ...overrides,
  };
}

describe("computeAttendance — the spec's own worked examples", () => {
  it("punch-out one minute after shift end → no OT and no extra pay", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "14:01" }), rule);
    assert.deepEqual(r.statusTags, ["present"]);
    assert.equal(r.paidDayFraction, 1);
    assert.equal(r.overtimeMinutes, 0);
    assert.equal(r.workedMinutes, 481);
  });

  it("punch-out 10 minutes after shift end → no partial OT", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "14:10" }), rule);
    assert.equal(r.overtimeMinutes, 0);
    assert.ok(r.notes.some((note) => note.includes("no partial OT is paid")));
  });

  it("OT is earned only after completing the full configured 2h block", () => {
    const beforeThreshold = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "15:59" }), rule);
    const atThreshold = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "16:00" }), rule);
    const beyondThreshold = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "16:30" }), rule);
    assert.equal(beforeThreshold.overtimeMinutes, 0);
    assert.equal(atThreshold.overtimeMinutes, 120);
    assert.equal(beyondThreshold.overtimeMinutes, 120);
  });

  it("punch-in at 06:05 (on the threshold) is still a full day", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:05", punchOut: "14:10" }), rule);
    assert.ok(r.statusTags.includes("present"));
    assert.equal(r.paidDayFraction, 1);
  });

  it("punch-in at 06:10 (after 06:05 threshold) → half day; late punch-out does not create partial OT", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:10", punchOut: "14:10" }), rule);
    assert.deepEqual(r.statusTags, ["half-day"]);
    assert.equal(r.paidDayFraction, 0.5);
    assert.equal(r.overtimeMinutes, 0);
  });

  it("stays past the 14:00–14:30 window and keeps working → overtime, capped at 2h", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "17:00" }), rule);
    assert.ok(r.statusTags.includes("present"));
    assert.ok(r.statusTags.includes("overtime"));
    // 17:00 is 180m past the 14:00 shift end, but max OT is 120m.
    assert.equal(r.overtimeMinutes, 120);
  });

  it("a rule with a legacy 3h max still pays only the strict 2h OT block", () => {
    const legacy = { ...rule, maxOvertimeMinutes: 180 };
    const r = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "17:00" }), legacy);
    assert.equal(r.overtimeMinutes, 120);
  });

  it("punches out inside the window exactly at 14:00 → no overtime", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:00", punchOut: "14:00" }), rule);
    assert.equal(r.overtimeMinutes, 0);
  });

  it("late by a small amount under half-day threshold still flags 'late' when grace is tighter", () => {
    const looseGrace = { ...rule, gracePeriodMinutes: 0, halfDayAfterMinutes: 5 };
    const r = computeAttendance(baseInput({ punchIn: "06:03", punchOut: "14:05" }), looseGrace);
    assert.ok(r.statusTags.includes("present"));
    assert.ok(r.statusTags.includes("late"));
  });
});

describe("computeAttendance — day-type flags", () => {
  it("holiday marked paid contributes a full paid day with no punches needed", () => {
    const r = computeAttendance(baseInput({ isHoliday: true, holidayPaid: true, holidayName: "Diwali" }), rule);
    assert.deepEqual(r.statusTags, ["holiday"]);
    assert.equal(r.paidDayFraction, 1);
  });

  it("unpaid leave contributes zero pay", () => {
    const r = computeAttendance(baseInput({ isLeave: true, leavePaid: false }), rule);
    assert.deepEqual(r.statusTags, ["on-leave"]);
    assert.equal(r.paidDayFraction, 0);
  });

  it("weekly off is excluded from pay and does not count as absent", () => {
    const r = computeAttendance(baseInput({ isWeeklyOff: true }), rule);
    assert.deepEqual(r.statusTags, ["weekly-off"]);
    assert.equal(r.paidDayFraction, 0);
  });

  it("no punches and no other flag → absent", () => {
    const r = computeAttendance(baseInput(), rule);
    assert.deepEqual(r.statusTags, ["absent"]);
    assert.equal(r.paidDayFraction, 0);
  });

  it("only a punch-in, no punch-out → missing-punch + incomplete, needs manual fix", () => {
    const r = computeAttendance(baseInput({ punchIn: "06:00" }), rule);
    assert.deepEqual(r.statusTags, ["missing-punch", "incomplete"]);
    assert.equal(r.paidDayFraction, 0);
  });
});

describe("applyManualAttendance", () => {
  it("overrides fields, keeps unspecified ones from the baseline, and tags manually-adjusted", () => {
    const baseline = computeAttendance(baseInput({ punchIn: "06:10", punchOut: "14:10" }), rule);
    const fixed = applyManualAttendance(["present"], { paidDayFraction: 1 }, baseline);
    assert.deepEqual(fixed.statusTags, ["present", "manually-adjusted"]);
    assert.equal(fixed.paidDayFraction, 1);
    assert.equal(fixed.workedMinutes, baseline.workedMinutes);
  });
});

describe("shift-specific overtime regressions", () => {
  it("B shift 22:01 records no partial OT", () => {
    const b = { ...rule, code: "B" as const, name: "B Shift", shiftStart: "14:00", shiftEnd: "22:00", punchOutWindowStart: "22:00", punchOutWindowEnd: "22:30", overnight: false };
    const r = computeAttendance(baseInput({ shiftRuleId: b.id, punchIn: "14:00", punchOut: "22:01" }), b);
    assert.equal(r.overtimeMinutes, 0);
  });
  it("B shift 00:00 completes exactly the strict 2h OT block", () => {
    const b = { ...rule, code: "B" as const, name: "B Shift", shiftStart: "14:00", shiftEnd: "22:00", punchOutWindowStart: "22:00", punchOutWindowEnd: "22:30", overnight: false };
    const r = computeAttendance(baseInput({ shiftRuleId: b.id, punchIn: "14:00", punchOut: "00:00" }), b);
    assert.equal(r.overtimeMinutes, 120);
  });

  it("B shift can reach midnight for a full 2h OT suggestion", () => {
    const b = { ...rule, code: "B" as const, name: "B Shift", shiftStart: "14:00", shiftEnd: "22:00", punchOutWindowStart: "22:00", punchOutWindowEnd: "22:30", overnight: false };
    const suggested = suggestPunchTimesForStatus("overtime", b);
    assert.deepEqual(suggested, { punchIn: "14:00", punchOut: "00:00" });
    const r = computeAttendance(baseInput({ shiftRuleId: b.id, punchIn: suggested.punchIn, punchOut: suggested.punchOut }), b);
    assert.equal(r.workedMinutes, 600);
    assert.equal(r.overtimeMinutes, 120);
  });
  it("C shift 06:01 after an overnight shift earns no partial OT", () => {
    const c = { ...rule, code: "C" as const, name: "C Shift", shiftStart: "22:00", shiftEnd: "06:00", punchOutWindowStart: "06:00", punchOutWindowEnd: "06:30", overnight: true };
    const r = computeAttendance(baseInput({ shiftRuleId: c.id, punchIn: "22:00", punchOut: "06:01" }), c);
    assert.equal(r.workedMinutes, 481);
    assert.equal(r.overtimeMinutes, 0); // strict rule: no partial OT
  });
});


it("quick status suggestions generate editable punch pairs", () => {
  const rule = makeShiftRule("B", "B", "14:00", "22:00", false);
  assert.deepEqual(suggestPunchTimesForStatus("present", rule), { punchIn: "14:00", punchOut: "22:00" });
  assert.deepEqual(suggestPunchTimesForStatus("half-day", rule), { punchIn: "14:00", punchOut: "18:00" });
  assert.deepEqual(suggestPunchTimesForStatus("late", rule), { punchIn: "14:06", punchOut: "22:00" });
  assert.deepEqual(suggestPunchTimesForStatus("overtime", rule), { punchIn: "14:00", punchOut: "00:00" });
});
