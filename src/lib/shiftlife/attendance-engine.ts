import { parseHm } from "./time.ts";
import { OT_BLOCK_MINUTES } from "./engine-utils.ts";
import type { AttendanceComputation, AttendanceInput, AttendanceOverrides, AttendanceStatusTag, ShiftRule } from "./attendance-types.ts";

function validHm(value: string | null): boolean {
  if (!value || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
  return true;
}

function normalizedEndMinutes(rule: ShiftRule, value: string): number {
  let end = parseHm(value);
  const start = parseHm(rule.shiftStart);
  if (rule.overnight && end <= start) end += 1440;
  return end;
}

function punchOutMinutes(rule: ShiftRule, punchIn: string, punchOut: string): number {
  let out = parseHm(punchOut);
  const inMin = parseHm(punchIn);
  if (rule.overnight && out <= inMin) out += 1440;
  // A non-overnight shift can legitimately cross midnight when the configured
  // maximum OT extends beyond 24:00 (e.g. B 14:00–22:00 + 2h = 00:00).
  // Only allow that rollover when the configured OT horizon requires it; do
  // not silently turn arbitrary reversed times into a 20h workday.
  if (!rule.overnight && out < inMin) {
    const shiftEnd = parseHm(rule.shiftEnd);
    const otHorizon = shiftEnd + Math.max(0, rule.maxOvertimeMinutes);
    if (otHorizon >= 1440 && out <= otHorizon - 1440) out += 1440;
  }
  return out;
}

/**
 * Pure attendance engine. The UI/store must never reimplement salary/OT rules.
 * A date is always interpreted through the selected shift rule, including C's
 * cross-midnight end. OT begins from the configured shift end (plus any explicit
 * OT-start offset), never from the optional punch-out window.
 */
export function computeAttendance(input: AttendanceInput, rule: ShiftRule): AttendanceComputation {
  const notes: string[] = [];

  if (input.isLeave && !input.punchIn && !input.punchOut) {
    return {
      statusTags: ["on-leave"],
      workedMinutes: 0,
      lateMinutes: 0,
      overtimeMinutes: 0,
      paidDayFraction: input.leavePaid ? 1 : 0,
      notes: [input.leavePaid ? "Paid leave." : "Unpaid leave."],
    };
  }

  if (!input.punchIn && !input.punchOut) {
    if (input.isHoliday) {
      return {
        statusTags: ["holiday"],
        workedMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
        paidDayFraction: input.holidayPaid ? 1 : 0,
        notes: [input.holidayName ? `Holiday: ${input.holidayName}.` : "Holiday.", input.holidayPaid ? "Marked paid." : "Marked unpaid."],
      };
    }
    if (input.isWeeklyOff) {
      return {
        statusTags: ["weekly-off"],
        workedMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
        paidDayFraction: 0,
        notes: ["Weekly off — not counted as absent."],
      };
    }
    return {
      statusTags: ["absent"],
      workedMinutes: 0,
      lateMinutes: 0,
      overtimeMinutes: 0,
      paidDayFraction: 0,
      notes: ["No punch-in or punch-out recorded."],
    };
  }

  if (!input.punchIn || !input.punchOut || !validHm(input.punchIn) || !validHm(input.punchOut)) {
    return {
      statusTags: ["missing-punch", "incomplete"],
      workedMinutes: 0,
      lateMinutes: 0,
      overtimeMinutes: 0,
      paidDayFraction: 0,
      notes: [!input.punchIn ? "Punch-in missing." : !input.punchOut ? "Punch-out missing." : "Invalid punch time.", "Complete or correct the punch pair before payroll is finalized."],
    };
  }

  const punchInMin = parseHm(input.punchIn);
  const punchOutMin = punchOutMinutes(rule, input.punchIn, input.punchOut);
  const shiftStartMin = parseHm(rule.shiftStart);
  const shiftEndMin = normalizedEndMinutes(rule, rule.shiftEnd);

  if (punchOutMin < punchInMin) {
    return {
      statusTags: ["missing-punch", "incomplete"],
      workedMinutes: 0,
      lateMinutes: 0,
      overtimeMinutes: 0,
      paidDayFraction: 0,
      notes: ["Punch-out cannot be earlier than punch-in for a non-overnight shift."],
    };
  }

  const workedMinutes = Math.max(0, punchOutMin - punchInMin);
  const lateMinutes = Math.max(0, punchInMin - shiftStartMin);
  const tags: AttendanceStatusTag[] = [];
  let paidDayFraction = 1;

  if (lateMinutes > rule.halfDayAfterMinutes) {
    tags.push("half-day");
    paidDayFraction = 0.5;
    notes.push(`Punched in ${lateMinutes}m after shift start; half-day threshold is ${rule.halfDayAfterMinutes}m.`);
  } else {
    tags.push("present");
    if (lateMinutes > rule.gracePeriodMinutes) {
      tags.push("late");
      notes.push(`Punched in ${lateMinutes}m late; grace is ${rule.gracePeriodMinutes}m.`);
    }
  }

  // OT is a strict full-block rule, not a per-minute earning rule.
  // The user only receives OT when they complete the configured maximum OT
  // block after the scheduled shift. For the current 2h rule:
  //   14:00 -> 0 OT
  //   14:10 -> 0 OT (late punch-out, no extra pay)
  //   15:59 -> 0 OT
  //   16:00 -> exactly 120m OT
  //   16:30 -> exactly 120m OT (never 150m)
  // Keep the legacy otStartsAfterMinutes field for forward-compatible stored
  // data, but it must not create partial OT compensation.
  const configuredOtMinutes = OT_BLOCK_MINUTES; // strict payroll rule: OT is always one full block
  const otQualificationTime = shiftEndMin + configuredOtMinutes;
  const overtimeMinutes = configuredOtMinutes > 0 && punchOutMin >= otQualificationTime
    ? configuredOtMinutes
    : 0;
  if (overtimeMinutes > 0) {
    tags.push("overtime");
    notes.push(`Full OT block completed: ${overtimeMinutes}m.`);
  } else if (punchOutMin > shiftEndMin) {
    notes.push(`Punched out ${punchOutMin - shiftEndMin}m after shift end; no partial OT is paid.`);
  }

  if (input.isHoliday) {
    // Worked holiday keeps the holiday identity while retaining worked/OT data.
    tags.unshift("holiday");
    if (input.holidayPaid) paidDayFraction = Math.max(paidDayFraction, 1);
    notes.unshift(input.holidayName ? `Holiday: ${input.holidayName}.` : "Holiday.");
  } else if (input.isWeeklyOff) {
    // If the user deliberately records punches on an off-day, it is a worked day,
    // not an accidental absence. Salary policy can still be manually adjusted.
    tags.unshift("weekly-off");
    paidDayFraction = 1;
    notes.unshift("Worked on a scheduled weekly off.");
  }

  return { statusTags: dedupe(tags), workedMinutes, lateMinutes, overtimeMinutes, paidDayFraction, notes };
}

/**
 * Generates a sensible punch pair when the user chooses a manual status.
 * Manual status is still an override, but the user no longer has to invent
 * punch times just to record a known Present/Half Day/Late/OT day.
 */
export function suggestPunchTimesForStatus(
  status: AttendanceStatusTag,
  rule: ShiftRule,
): { punchIn: string | null; punchOut: string | null } {
  const start = parseHm(rule.shiftStart);
  const end = normalizedEndMinutes(rule, rule.shiftEnd);
  const toHm = (minutes: number) => {
    const normalized = ((minutes % 1440) + 1440) % 1440;
    return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
  };
  if (status === "on-leave" || status === "absent" || status === "holiday" || status === "weekly-off") return { punchIn: null, punchOut: null };
  if (status === "half-day") return { punchIn: rule.shiftStart, punchOut: toHm(start + Math.floor(rule.standardWorkMinutes / 2)) };
  if (status === "late") return { punchIn: toHm(start + rule.gracePeriodMinutes + 1), punchOut: toHm(end) };
  if (status === "overtime") {
    // Selecting OT means: complete the configured shift and use the full
    // configured daily OT allowance as the suggested punch-out. The user can
    // still edit the generated time before saving.
    const maxOt = Math.max(0, rule.maxOvertimeMinutes);
    return { punchIn: rule.shiftStart, punchOut: toHm(end + maxOt) };
  }
  if (status === "missing-punch" || status === "incomplete") return { punchIn: rule.shiftStart, punchOut: null };
  return { punchIn: rule.shiftStart, punchOut: toHm(end) };
}

export function hasOverrides(ov: AttendanceOverrides | undefined): ov is AttendanceOverrides {
  return Boolean(ov && (ov.statusTags?.length || ov.workedMinutes !== undefined || ov.overtimeMinutes !== undefined || ov.paidDayFraction !== undefined));
}

function fractionForTags(tags: AttendanceStatusTag[], base: AttendanceComputation, ctx: { leavePaid: boolean; holidayPaid: boolean }): number {
  if (tags.includes("absent") || tags.includes("missing-punch") || tags.includes("incomplete")) return 0;
  if (tags.includes("on-leave")) return ctx.leavePaid ? 1 : 0;
  if (tags.includes("half-day")) return 0.5;
  if (tags.includes("present") || tags.includes("late") || tags.includes("overtime")) return 1;
  if (tags.includes("holiday")) return base.paidDayFraction > 0 ? base.paidDayFraction : ctx.holidayPaid ? 1 : 0;
  if (tags.includes("weekly-off")) return base.paidDayFraction;
  return base.paidDayFraction;
}

/**
 * Layer explicit human overrides on top of a FRESH automatic computation.
 * Always called with a freshly computed `base`, so punch changes can never be
 * hidden behind old numbers. Keeps tags, OT minutes and pay fraction consistent.
 */
export function applyOverrides(
  base: AttendanceComputation,
  ov: AttendanceOverrides | undefined,
  ctx: { leavePaid: boolean; holidayPaid: boolean },
): AttendanceComputation {
  if (!hasOverrides(ov)) return base;
  const tagOverride = ov.statusTags?.length ? [...new Set(ov.statusTags.filter((t) => t !== "manually-adjusted"))] : undefined;
  let tags: AttendanceStatusTag[] = tagOverride ? [...tagOverride] : [...base.statusTags];
  const paidDayFraction = ov.paidDayFraction !== undefined
    ? Math.min(1, Math.max(0, ov.paidDayFraction))
    : tagOverride ? fractionForTags(tags, base, ctx) : base.paidDayFraction;
  let overtimeMinutes = ov.overtimeMinutes ?? base.overtimeMinutes;
  // Explicitly tagging a day as OT without giving minutes means "the OT block happened".
  if (tagOverride?.includes("overtime") && ov.overtimeMinutes === undefined && overtimeMinutes === 0) overtimeMinutes = OT_BLOCK_MINUTES;
  overtimeMinutes = Math.min(OT_BLOCK_MINUTES, Math.max(0, Math.round(overtimeMinutes)));
  tags = tags.filter((t) => t !== "overtime");
  if (overtimeMinutes > 0) tags.push("overtime");
  const workedMinutes = Math.max(0, Math.round(ov.workedMinutes ?? base.workedMinutes));
  return {
    statusTags: dedupe(tags),
    workedMinutes,
    lateMinutes: base.lateMinutes,
    overtimeMinutes,
    paidDayFraction,
    notes: base.notes,
  };
}

export function applyManualAttendance(
  overrideTags: AttendanceStatusTag[],
  overrides: Partial<Pick<AttendanceComputation, "workedMinutes" | "overtimeMinutes" | "lateMinutes" | "paidDayFraction">>,
  baseline: AttendanceComputation,
): AttendanceComputation {
  const tags: AttendanceStatusTag[] = overrideTags.includes("manually-adjusted") ? overrideTags : [...overrideTags, "manually-adjusted"];
  return {
    statusTags: tags,
    workedMinutes: overrides.workedMinutes ?? baseline.workedMinutes,
    overtimeMinutes: overrides.overtimeMinutes ?? baseline.overtimeMinutes,
    lateMinutes: overrides.lateMinutes ?? baseline.lateMinutes,
    paidDayFraction: overrides.paidDayFraction ?? baseline.paidDayFraction,
    notes: baseline.notes,
  };
}

function dedupe(tags: AttendanceStatusTag[]): AttendanceStatusTag[] {
  return [...new Set(tags)];
}
