import { uid } from "./engine-utils.ts";
import type { ShiftRule } from "./attendance-types.ts";

const BASE_RULE = {
  gracePeriodMinutes: 5,
  halfDayAfterMinutes: 5,
  otStartsAfterMinutes: 0,
  maxOvertimeMinutes: 120,
  standardWorkMinutes: 480,
  weeklyOffWeekdays: [0],
} as const;

function windowEnd(start: string, minutes: number): string {
  const [h, m] = start.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor((total % 1440) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function makeShiftRule(
  code: "A" | "B" | "C" | "SUNDAY",
  name: string,
  shiftStart: string,
  shiftEnd: string,
  overnight = false,
  overrides: Partial<Omit<ShiftRule, "id" | "code" | "name" | "shiftStart" | "shiftEnd" | "overnight">> = {},
): ShiftRule {
  return {
    id: `shift_${code.toLowerCase()}`,
    code,
    name,
    shiftStart,
    shiftEnd,
    overnight,
    punchOutWindowStart: shiftEnd,
    punchOutWindowEnd: windowEnd(shiftEnd, 30),
    ...BASE_RULE,
    weeklyOffWeekdays: [...BASE_RULE.weeklyOffWeekdays],
    ...overrides,
  };
}

/** Default factory rule retained for backward compatibility with older imports/tests. */
export function defaultShiftRule(): ShiftRule {
  return makeShiftRule("A", "A Shift", "06:00", "14:00", false);
}

export function defaultShiftRules(): ShiftRule[] {
  return [
    makeShiftRule("A", "A Shift", "06:00", "14:00", false),
    makeShiftRule("B", "B Shift", "14:00", "22:00", false),
    makeShiftRule("C", "C Shift", "22:00", "06:00", true),
  ];
}

export function createShiftRule(overrides: Partial<Omit<ShiftRule, "id">> & { name: string }): ShiftRule {
  return { ...defaultShiftRule(), id: uid("shiftrule"), ...overrides };
}
