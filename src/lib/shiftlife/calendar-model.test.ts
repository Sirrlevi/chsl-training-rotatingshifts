import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAttendancePatch } from "./attendance-actions.ts";
import { attendanceDaysForMonth } from "./attendance-selectors.ts";
import { buildCalendarCell, buildMonthStats, classifyAttendance, monthHolidayRows } from "./calendar-model.ts";
import { seedHolidays } from "./holidays.ts";
import { defaultShiftRules } from "./shift-rules.ts";
import { DEFAULT_CYCLE_START, DEFAULT_SEQUENCE, defaultShiftHours } from "./shifts.ts";
import type { AttendanceRecord, HolidayDefinition } from "./attendance-types.ts";

const rules = defaultShiftRules();
function makeState(over: Record<string, unknown> = {}): any {
  return {
    shift: { cycleStart: DEFAULT_CYCLE_START, sequence: DEFAULT_SEQUENCE, hours: defaultShiftHours(), skipWeekdays: [0], timezone: "Asia/Kolkata" },
    overrides: [],
    sundayJob: { enabled: false, title: "Sunday job", start: "09:00", end: "15:00", payInr: 500, skipDates: [] },
    shiftRules: rules,
    activeShiftRuleId: rules[0]!.id,
    holidays: seedHolidays(),
    attendanceRecords: [] as AttendanceRecord[],
    ...over,
  };
}
const hol = (over: Partial<HolidayDefinition>): HolidayDefinition => ({ id: "h", name: "Test", category: "company", date: "2026-10-14", recurringAnnually: false, paid: true, enabled: true, verified: true, source: "custom", ...over });
const cellFor = (state: any, date: string, mode: "calendar" | "attendance", today = "2026-10-14") => {
  const days = attendanceDaysForMonth(state, date.slice(0, 7));
  return buildCalendarCell({ date, month: date.slice(0, 7), today, mode, day: days.find((d) => d.date === date) });
};
const save = (state: any, date: string, patch: any) => {
  const r = applyAttendancePatch({ existing: state.attendanceRecords.find((x: AttendanceRecord) => x.date === date), date, patch, state, manualEdit: false });
  state.attendanceRecords = [...state.attendanceRecords.filter((x: AttendanceRecord) => x.date !== date), r];
  return r;
};

describe("calendar mode (roster layer)", () => {
  it("Sunday is a locked, hatched, unselectable weekly off", () => {
    const c = cellFor(makeState(), "2026-10-11", "calendar");
    assert.equal(c.tone, "sunday-off");
    assert.equal(c.style, "hatch");
    assert.equal(c.locked, true);
    assert.equal(c.selectable, false);
  });
  it("working days show their shift badge (Oct 13 is an A-shift Tuesday)", () => {
    const c = cellFor(makeState(), "2026-10-13", "calendar");
    assert.equal(c.badge?.text, "A");
    assert.equal(c.badge?.tone, "shift-a");
    assert.equal(c.selectable, true);
  });
  it("paid holidays are solid, unpaid holidays are dashed, each in its category colour", () => {
    const paid = cellFor(makeState({ holidays: [hol({ paid: true, category: "company" })] }), "2026-10-14", "calendar");
    const unpaid = cellFor(makeState({ holidays: [hol({ paid: false, category: "custom" })] }), "2026-10-14", "calendar");
    assert.deepEqual([paid.tone, paid.style, paid.caption], ["company", "solid", "Paid"]);
    assert.deepEqual([unpaid.tone, unpaid.style, unpaid.caption], ["custom", "dashed", "Unpaid"]);
  });
  it("Gandhi Jayanti (Oct 2) is a national paid holiday", () => {
    const c = cellFor(makeState(), "2026-10-02", "calendar");
    assert.equal(c.tone, "national");
    assert.equal(c.style, "solid");
  });
  it("a Sunday job turns the Sunday into a working, selectable day", () => {
    const c = cellFor(makeState({ sundayJob: { enabled: true, title: "Sunday job", start: "09:00", end: "15:00", payInr: 500, skipDates: [] } }), "2026-10-11", "calendar");
    assert.equal(c.tone, "sunday-job");
    assert.equal(c.badge?.text, "SJ");
    assert.equal(c.locked, false);
  });
  it("a Working-day override on a Sunday unlocks it and is NOT treated as a holiday", () => {
    const state = makeState({ holidays: [hol({ category: "working", date: "2026-10-11", name: "Extra shift" })] });
    const c = cellFor(state, "2026-10-11", "calendar");
    assert.equal(c.tone, "working-override");
    assert.equal(c.locked, false);
    const days = attendanceDaysForMonth(state, "2026-10");
    assert.equal(days.find((d) => d.date === "2026-10-11")?.holiday, null);
    assert.equal(buildMonthStats(days, "2026-10-20").holidays.total, 0); // only the working override exists: not a holiday
  });
  it("days outside the month are inert", () => {
    const c = buildCalendarCell({ date: "2026-09-30", month: "2026-10", today: "2026-10-14", mode: "calendar", day: undefined });
    assert.equal(c.inMonth, false);
    assert.equal(c.selectable, false);
  });
});

describe("attendance mode (P / A / L / HD / H / OFF)", () => {
  it("present with OT shows P, hours and an OT amount", () => {
    const state = makeState();
    save(state, "2026-10-13", { punchIn: "06:00", punchOut: "16:00" });
    const c = cellFor(state, "2026-10-13", "attendance");
    assert.equal(c.badge?.text, "P");
    assert.equal(c.tone, "present");
    assert.equal(c.otMinutes, 120);
    assert.equal(c.caption, "10h");
  });
  it("manual absent → A, leave → L (paid solid / unpaid dashed), half → HD, missing punch → !", () => {
    const state = makeState();
    save(state, "2026-10-13", { statusOverride: ["absent"] });
    assert.equal(cellFor(state, "2026-10-13", "attendance").badge?.text, "A");
    save(state, "2026-10-14", { isLeave: true, leavePaid: true });
    const paidL = cellFor(state, "2026-10-14", "attendance", "2026-10-20");
    assert.deepEqual([paidL.badge?.text, paidL.style, paidL.caption], ["L", "solid", "Paid"]);
    save(state, "2026-10-15", { isLeave: true, leavePaid: false });
    assert.equal(cellFor(state, "2026-10-15", "attendance", "2026-10-20").style, "dashed");
    save(state, "2026-10-16", { punchIn: "06:00", punchOut: "10:00", statusOverride: ["half-day"] });
    assert.equal(cellFor(state, "2026-10-16", "attendance", "2026-10-20").badge?.text, "HD");
    save(state, "2026-10-17", { punchIn: "06:00" });
    assert.equal(cellFor(state, "2026-10-17", "attendance", "2026-10-20").badge?.text, "!");
  });
  it("late punch-in raises the late dot; manual edits raise the manual dot", () => {
    // default rules have grace == half-day threshold (5m), so open a late window first
    const state = makeState({ shiftRules: rules.map((r) => (r.code === "A" ? { ...r, halfDayAfterMinutes: 30 } : r)) });
    save(state, "2026-10-13", { punchIn: "06:20", punchOut: "14:00" });
    const c = cellFor(state, "2026-10-13", "attendance");
    assert.equal(c.late, true);
    const m = applyAttendancePatch({ existing: state.attendanceRecords[0], date: "2026-10-13", patch: { notes: "x" }, state });
    state.attendanceRecords = [m];
    assert.equal(cellFor(state, "2026-10-13", "attendance").manual, true);
  });
  it("a past working day with no record is 'not marked'; today and future show the shift as text", () => {
    const state = makeState();
    const past = cellFor(state, "2026-10-13", "attendance", "2026-10-14");
    assert.deepEqual([past.tone, past.badge?.text], ["unmarked", "–"]);
    // shift is shown as text ("A shift"), never as a letter badge that could look like Absent
    const today = cellFor(state, "2026-10-14", "attendance", "2026-10-14");
    assert.deepEqual([today.badge, today.caption], [null, "A shift"]);
    const future = cellFor(state, "2026-10-16", "attendance", "2026-10-14");
    assert.deepEqual([future.badge, future.caption], [null, "A shift"]);
  });
  it("holiday without a record shows H in the holiday's colour; Sunday shows OFF", () => {
    const state = makeState({ holidays: [hol({ paid: true, category: "optional" })] });
    const h = cellFor(state, "2026-10-14", "attendance", "2026-10-20");
    assert.deepEqual([h.badge?.text, h.tone], ["H", "optional"]);
    const sun = cellFor(state, "2026-10-11", "attendance", "2026-10-20");
    assert.deepEqual([sun.badge?.text, sun.locked], ["OFF", true]);
  });
  it("working on a holiday shows P with a holiday marker dot", () => {
    const state = makeState({ holidays: [hol({ paid: true, category: "company" })] });
    save(state, "2026-10-14", { punchIn: "06:00", punchOut: "14:00" });
    const c = cellFor(state, "2026-10-14", "attendance", "2026-10-20");
    assert.equal(c.badge?.text, "P");
    assert.equal(c.marker, "company");
  });
});

describe("month stats + holiday list", () => {
  it("counts present/half/absent/leave/OT/not-marked correctly", () => {
    const state = makeState();
    save(state, "2026-10-01", { punchIn: "22:00", punchOut: "06:00" }); // C week
    save(state, "2026-10-05", { punchIn: "14:00", punchOut: "00:00" }); // B week, full OT block
    save(state, "2026-10-06", { statusOverride: ["absent"] });
    save(state, "2026-10-07", { isLeave: true, leavePaid: true });
    const days = attendanceDaysForMonth(state, "2026-10");
    const s = buildMonthStats(days, "2026-10-10");
    assert.equal(s.present, 2);
    assert.equal(s.absent, 1);
    assert.equal(s.leave, 1);
    assert.equal(s.otMinutes, 120);
    // Oct 1-9 minus Oct 2 holiday, minus Sunday Oct 4, minus the 4 recorded days → 3 unmarked (3, 8, 9)
    assert.equal(s.unmarked, 3);
    assert.equal(s.weeklyOffs, 4); // Sundays: Oct 4, 11, 18, 25
  });
  it("lists the month's holidays with their tone", () => {
    const rows = monthHolidayRows(attendanceDaysForMonth(makeState(), "2026-10"));
    assert.ok(rows.some((r) => r.date === "2026-10-02" && r.tone === "national"));
  });
  it("classifyAttendance never returns unpaid for a normal present day", () => {
    const state = makeState();
    const r = save(state, "2026-10-13", { punchIn: "06:00", punchOut: "14:00" });
    assert.equal(classifyAttendance(r).paid, true);
  });
});
