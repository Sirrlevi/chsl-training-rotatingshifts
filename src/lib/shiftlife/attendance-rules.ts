import { makeShiftRule } from "./shift-rules.ts";
import { resolveShift } from "./shifts.ts";
import type { ShiftRule } from "./attendance-types.ts";
import type { AppState } from "./types.ts";

export type RuleCode = "A" | "B" | "C" | "SUNDAY";

export function activeShiftRule(s: Pick<AppState, "shiftRules" | "activeShiftRuleId">): ShiftRule {
  return s.shiftRules.find((r) => r.id === s.activeShiftRuleId) ?? s.shiftRules[0]!;
}

export function addMinutesToHm(hm: string, minutes: number): string {
  const [h, m] = hm.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const normalized = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

/**
 * Single source of truth for "which shift rule applies to this date".
 * Pure (no store/zustand) so the store, the selectors, the UI and the unit
 * tests all resolve a date the exact same way.
 */
export function ruleForDate(
  s: Pick<AppState, "shift" | "overrides" | "sundayJob" | "shiftRules" | "activeShiftRuleId">,
  date: string,
  forcedCode?: RuleCode | null,
): { rule: ShiftRule; code: RuleCode | null; forceWorkingDay: boolean } {
  const resolved = resolveShift(date, s.shift, s.overrides, s.sundayJob);
  const code: RuleCode | null = forcedCode === undefined || forcedCode === null ? (resolved.sundayJob ? "SUNDAY" : resolved.code) : forcedCode;
  if (code === "SUNDAY") {
    const base = s.shiftRules.find((r) => r.code === "A") ?? activeShiftRule(s);
    return {
      code,
      forceWorkingDay: true,
      rule: makeShiftRule("SUNDAY", s.sundayJob.title || "Sunday job", s.sundayJob.start, s.sundayJob.end, false, {
        gracePeriodMinutes: base.gracePeriodMinutes,
        halfDayAfterMinutes: base.halfDayAfterMinutes,
        punchOutWindowStart: s.sundayJob.end,
        punchOutWindowEnd: addMinutesToHm(s.sundayJob.end, 30),
        maxOvertimeMinutes: base.maxOvertimeMinutes,
        standardWorkMinutes: base.standardWorkMinutes,
        weeklyOffWeekdays: base.weeklyOffWeekdays,
      }),
    };
  }
  const rule = code ? (s.shiftRules.find((r) => r.code === code) ?? s.shiftRules.find((r) => r.id === s.activeShiftRuleId) ?? s.shiftRules[0]!) : activeShiftRule(s);
  return { code, forceWorkingDay: Boolean(code), rule };
}
