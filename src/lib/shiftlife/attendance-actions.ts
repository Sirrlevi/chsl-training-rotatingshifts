import { addDaysKey } from "./time.ts";
import { buildAttendanceRecord, markManuallyAdjusted, recalculateAttendanceRecord } from "./attendance-integration.ts";
import { hasOverrides } from "./attendance-engine.ts";
import { ruleForDate, type RuleCode } from "./attendance-rules.ts";
import type { AttendanceOverrides, AttendanceRecord, AttendanceStatusTag, HolidayDefinition, ShiftRule } from "./attendance-types.ts";
import type { AppState } from "./types.ts";

/**
 * Patch semantics (this is what keeps manual entry honest):
 *   undefined → leave as it is      null → clear (back to automatic)      value → set
 * Punch fields: undefined = unchanged, null = remove the punch.
 */
export interface AttendancePatch {
  shiftCode?: RuleCode | null;
  punchIn?: string | null;
  punchOut?: string | null;
  isLeave?: boolean;
  leavePaid?: boolean;
  notes?: string;
  statusOverride?: AttendanceStatusTag[] | null;
  paidDayFractionOverride?: number | null;
  overtimeMinutesOverride?: number | null;
  workedMinutesOverride?: number | null;
  dailyEarningOverride?: number | null;
}

type RuleState = Pick<AppState, "shift" | "overrides" | "sundayJob" | "shiftRules" | "activeShiftRuleId" | "holidays">;

export function applyAttendancePatch(args: {
  existing: AttendanceRecord | undefined;
  date: string;
  patch: AttendancePatch;
  state: RuleState;
  reason?: string;
  manualEdit?: boolean;
  now?: string;
}): AttendanceRecord {
  const { existing, date, patch, state } = args;
  const reason = args.reason ?? "Manual attendance edit";
  const manualEdit = args.manualEdit ?? true;
  const selectedCode = patch.shiftCode !== undefined ? patch.shiftCode : existing?.shiftCode;
  const { rule, code, forceWorkingDay } = ruleForDate(state, date, selectedCode);

  const base = existing ?? buildAttendanceRecord({ date, shiftCode: code, punchIn: null, punchOut: null, forceWorkingDay }, rule, state.holidays);

  // ---- explicit overrides only (never copied from computed) ----
  const ov: AttendanceOverrides = { ...(existing?.overrides ?? {}) };
  const punchInNext = patch.punchIn !== undefined ? patch.punchIn : base.punchIn;
  const punchOutNext = patch.punchOut !== undefined ? patch.punchOut : base.punchOut;
  const punchesChanged = punchInNext !== base.punchIn || punchOutNext !== base.punchOut;
  const setOrClear = <K extends keyof AttendanceOverrides>(key: K, value: AttendanceOverrides[K] | null | undefined) => {
    if (value === undefined) return;
    if (value === null || (Array.isArray(value) && value.length === 0)) delete ov[key];
    else ov[key] = value;
  };
  // Changing punches invalidates minute/fraction overrides tied to the OLD punches,
  // unless the caller is explicitly setting them in the same save.
  if (punchesChanged) {
    if (patch.workedMinutesOverride === undefined) delete ov.workedMinutes;
    if (patch.overtimeMinutesOverride === undefined) delete ov.overtimeMinutes;
    if (patch.paidDayFractionOverride === undefined && patch.statusOverride === undefined) delete ov.paidDayFraction;
  }
  setOrClear("statusTags", patch.statusOverride);
  setOrClear("workedMinutes", patch.workedMinutesOverride);
  setOrClear("overtimeMinutes", patch.overtimeMinutesOverride);
  setOrClear("paidDayFraction", patch.paidDayFractionOverride);
  if (patch.statusOverride !== undefined && patch.statusOverride !== null && patch.statusOverride.length && patch.paidDayFractionOverride === undefined) delete ov.paidDayFraction;

  const dailyEarningOverride = patch.dailyEarningOverride === undefined ? existing?.dailyEarningOverride : patch.dailyEarningOverride === null ? undefined : patch.dailyEarningOverride;

  const draft: AttendanceRecord = {
    ...base,
    shiftCode: code,
    shiftRuleId: rule.id,
    punchIn: punchInNext,
    punchOut: punchOutNext,
    isLeave: patch.isLeave ?? base.isLeave,
    leavePaid: patch.leavePaid ?? base.leavePaid,
    notes: patch.notes ?? base.notes,
    overrides: hasOverrides(ov) ? ov : undefined,
    dailyEarningOverride,
    isManuallyAdjusted: existing?.isManuallyAdjusted ?? false,
  };

  // ---- audit trail ----
  const edits: { field: string; from: string; to: string }[] = [];
  const track = (field: string, from: unknown, to: unknown) => {
    if (String(from ?? "") !== String(to ?? "")) edits.push({ field, from: String(from ?? "—"), to: String(to ?? "—") });
  };
  if (existing) {
    track("shift", existing.shiftCode, draft.shiftCode);
    track("punchIn", existing.punchIn, draft.punchIn);
    track("punchOut", existing.punchOut, draft.punchOut);
    track("leave", existing.isLeave, draft.isLeave);
    track("leavePaid", existing.leavePaid, draft.leavePaid);
    track("notes", existing.notes, draft.notes);
    track("status", (existing.overrides?.statusTags ?? []).join("+"), (draft.overrides?.statusTags ?? []).join("+"));
    track("workedMinutes", existing.overrides?.workedMinutes, draft.overrides?.workedMinutes);
    track("overtimeMinutes", existing.overrides?.overtimeMinutes, draft.overrides?.overtimeMinutes);
    track("paidDayFraction", existing.overrides?.paidDayFraction, draft.overrides?.paidDayFraction);
    track("dailyEarning", existing.dailyEarningOverride, draft.dailyEarningOverride);
  }

  const touchedManual = manualEdit && (existing ? edits.length > 0 : true);
  const hadOverrides = hasOverrides(draft.overrides) || draft.dailyEarningOverride !== undefined;
  const isManual = touchedManual || (existing?.isManuallyAdjusted ?? false) || hadOverrides;

  let next = recalculateAttendanceRecord({ ...draft, isManuallyAdjusted: isManual }, rule, state.holidays, { forceWorkingDay });
  const original = existing?.original ?? (existing ? { punchIn: existing.punchIn, punchOut: existing.punchOut, shiftCode: existing.shiftCode, computed: existing.computed } : undefined);
  next = { ...next, original: touchedManual ? (original ?? { punchIn: base.punchIn, punchOut: base.punchOut, shiftCode: base.shiftCode, computed: base.computed }) : existing?.original };

  if (touchedManual) {
    const logged = markManuallyAdjusted(next, edits.length ? edits : [{ field: "manual", from: "automatic", to: "manual" }], reason);
    next = { ...logged, history: logged.history.slice(-100) };
  }
  return next;
}

/**
 * Overnight shifts (C: 22:00 → 06:00): the worker punches OUT on the next
 * calendar day. Returns the still-open record from the previous day that this
 * punch-out belongs to, or undefined if it belongs to `date` itself.
 */
export function findOpenOvernightRecord(state: RuleState & { attendanceRecords: AttendanceRecord[] }, date: string): AttendanceRecord | undefined {
  const today = state.attendanceRecords.find((r) => r.date === date);
  if (today?.punchIn && !today.punchOut) return undefined;
  const prevDate = addDaysKey(date, -1);
  const prev = state.attendanceRecords.find((r) => r.date === prevDate);
  if (!prev || !prev.punchIn || prev.punchOut) return undefined;
  const { rule } = ruleForDate(state, prevDate, prev.shiftCode);
  return rule.overnight ? prev : undefined;
}

export function rederiveRecord(state: RuleState, record: AttendanceRecord): AttendanceRecord {
  const { rule, forceWorkingDay } = ruleForDate(state, record.date, record.shiftCode);
  return recalculateAttendanceRecord(record, rule, state.holidays, { forceWorkingDay });
}

export type { ShiftRule, HolidayDefinition };
