import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { uid } from "@/lib/utils";
import { mergeTopics } from "./content/syllabus";
import { createInitialState, defaultShiftSettings, defaultUserSettings } from "./defaults";
import { defaultShiftRules } from "./shift-rules";
import { applyGeneratedPlan, buildDayPlan, detectConflict } from "./scheduler";
import { addDaysKey, dateKeyInZone, elapsedMinutes, formatClock } from "./time";
import { resolveShift } from "./shifts";
import { clearManualAdjustment, normalizeRecordOverrides } from "./attendance-integration";
import { createCustomHoliday, mergeSeedHolidays } from "./holidays";
import { computeMonthlySalaryFromRecords } from "./attendance-selectors";
import { createShiftRule } from "./shift-rules";
import { ruleForDate } from "./attendance-rules";
import { applyAttendancePatch, findOpenOvernightRecord, rederiveRecord, type AttendancePatch } from "./attendance-actions";
import type {
  AppState,
  Commitment,
  CurrentAffairsEntry,
  EnergyMode,
  IncomeEntry,
  MistakeEntry,
  PracticeQuestion,
  ShiftOverride,
  SleepLog,
  Task,
  TaskStatus,
  TopicStatus,
  TypingSession,
  VocabWord,
  WorkoutLog,
} from "./types";
import type {
  HolidayDefinition,
  SalaryConfig,
  ShiftRule,
  AttendanceRecord,
} from "./attendance-types";

export const STORAGE_KEY = "shiftlife-v1";

/**
 * Upgrade + re-derive every attendance record from its inputs (punches, overrides)
 * and the current rules. Used on app start AND when a backup is restored, so old
 * data can never drift from what the engine says.
 */
function healAttendanceRecords<T extends AppState>(st: T): T {
  const rows = (st.attendanceRecords ?? []).map((r) => {
    try {
      const { rule, forceWorkingDay } = ruleForDate(st, r.date, r.shiftCode);
      return rederiveRecord(st, normalizeRecordOverrides(r, rule, st.holidays, { forceWorkingDay }));
    } catch {
      return r;
    }
  });
  return { ...st, attendanceRecords: rows };
}

function normalizeLegacyHolidays(s: AppState, legacy: any[]): HolidayDefinition[] {
  if (!Array.isArray(legacy) || legacy.length === 0) return s.holidays;
  if (legacy.every((h) => h && typeof h.category === "string")) return legacy as HolidayDefinition[];
  const categoryMap: Record<string, HolidayDefinition["category"]> = { company: "company", gazetted: "gazetted", optional: "optional", national: "national", custom: "custom", working: "working" };
  return legacy.map((h) => ({
    id: h.id ?? uid("hol"),
    name: h.name ?? "Holiday",
    category: categoryMap[h.type] ?? "custom",
    monthDay: h.recurringAnnual && h.date ? String(h.date).slice(5) : undefined,
    date: h.recurringAnnual ? undefined : h.date,
    recurringAnnually: Boolean(h.recurringAnnual),
    paid: h.paid !== false,
    description: h.description || undefined,
    enabled: h.enabled !== false,
    verified: true,
    source: h.source === "seed" ? "seed-gazetted" : "custom",
  }));
}

function normalizeLegacySalary(s: AppState, legacy: any): AppState["salaryConfig"] {
  if (!legacy) return s.salaryConfig;
  if (legacy.epf && legacy.canteen) return { ...s.salaryConfig, ...legacy, weeklyOffPaid: Boolean(legacy.weeklyOffPaid ?? s.salaryConfig.weeklyOffPaid), epf: { ...s.salaryConfig.epf, ...legacy.epf }, esi: { ...s.salaryConfig.esi, ...legacy.esi }, canteen: { ...s.salaryConfig.canteen, ...legacy.canteen }, lwf: { ...s.salaryConfig.lwf, ...legacy.lwf } };
  const deduction = (id: string, name: string, enabled: boolean, mode: "fixed" | "percent", amount: number, base: string, customBaseAmount?: number) => ({
    id, name, enabled, mode, amount: Number.isFinite(amount) ? Math.max(0, amount) : 0,
    base: base === "gross" ? "gross" as const : base === "custom" ? "custom" as const : "basic" as const,
    customBaseAmount,
  });
  return {
    dailyBasicRate: Number(legacy.dailyBasicRate ?? s.salaryConfig.dailyBasicRate),
    monthlyBasicSalary: Number(legacy.monthlyBasicSalary ?? s.salaryConfig.monthlyBasicSalary),
    standardWorkingDaysPerMonth: Number(legacy.workingDaysPerMonth ?? s.salaryConfig.standardWorkingDaysPerMonth),
    standardWorkHoursPerDay: Number(legacy.standardHoursPerDay ?? s.salaryConfig.standardWorkHoursPerDay),
    otHoursAllowedPerDay: Number(legacy.maxDailyOTMinutes != null ? legacy.maxDailyOTMinutes / 60 : legacy.otHoursPerDay ?? s.salaryConfig.otHoursAllowedPerDay),
    otHourlyRate: Number(legacy.otHourlyRate ?? s.salaryConfig.otHourlyRate),
    otRateMethod: legacy.otRateMethod === "hourly-rate" || legacy.otRateMethod === "custom" ? "fixed-hourly" : "half-day-basic",
    epf: deduction("epf", "EPF", legacy.epfEnabled !== false, "percent", legacy.epfRate ?? 12, legacy.epfBase ?? "basic"),
    esi: deduction("esi", "ESI", legacy.esiEnabled !== false, "percent", legacy.esiRate ?? 0.75, legacy.esiBase ?? "gross"),
    canteen: deduction("canteen", "Canteen", legacy.canteenEnabled !== false, legacy.canteenMode === "percentage" ? "percent" : "fixed", legacy.canteenValue ?? 255, legacy.canteenBase ?? "custom"),
    lwf: deduction("lwf", "LWF", legacy.lwfEnabled !== false, legacy.lwfMode === "percentage" ? "percent" : "fixed", legacy.lwfValue ?? 0.2, legacy.lwfBase ?? "basic"),
    weeklyOffPaid: Boolean(legacy.weeklyOffPaid ?? s.salaryConfig.weeklyOffPaid),
    otherDeductions: Array.isArray(legacy.otherDeductions) ? legacy.otherDeductions.map((d: any) => deduction(d.id ?? uid("ded"), d.name ?? "Other deduction", d.enabled !== false, d.mode === "percentage" ? "percent" : "fixed", d.value ?? d.amount ?? 0, d.base ?? "custom")) : s.salaryConfig.otherDeductions,
  };
}

function normalizeLegacyAttendance(s: AppState): AppState {
  const anyState = s as AppState & { attendance?: any[]; salaryHistory?: any[]; shiftRule?: any; notificationPrefs?: any; holidays?: any[]; salaryConfig?: any; version?: number };
  s.holidays = mergeSeedHolidays(normalizeLegacyHolidays(s, anyState.holidays ?? s.holidays));
  s.salaryConfig = normalizeLegacySalary(s, anyState.salaryConfig);
  if (anyState.shiftRule) {
    const legacy = anyState.shiftRule;
    s.shiftRules = s.shiftRules.map((r) => ({
      ...r,
      gracePeriodMinutes: Number(legacy.graceMinutes ?? r.gracePeriodMinutes),
      halfDayAfterMinutes: Number(legacy.halfDayAfterMinutes ?? r.halfDayAfterMinutes),
      punchOutWindowStart: legacy.punchOutStart ?? r.punchOutWindowStart,
      punchOutWindowEnd: legacy.punchOutEnd ?? r.punchOutWindowEnd,
      maxOvertimeMinutes: Number(legacy.maxOvertimeMinutes ?? r.maxOvertimeMinutes),
      standardWorkMinutes: Number(legacy.standardMinutes ?? r.standardWorkMinutes),
      weeklyOffWeekdays: Array.isArray(legacy.weeklyOffDays) ? legacy.weeklyOffDays : r.weeklyOffWeekdays,
    }));
  }
  if (!Array.isArray(anyState.attendance)) return s;
  if (s.attendanceRecords.length > 0) return s;
  const migrated: AttendanceRecord[] = anyState.attendance.map((row) => {
    const code = row.shiftCode ?? null;
    const rule = code && code !== "SUNDAY" ? (s.shiftRules.find((r) => r.code === code) ?? s.shiftRules[0]!) : s.shiftRules[0]!;
    const statusTags = Array.isArray(row.statuses) ? row.statuses : ["absent"];
    return {
      id: row.id ?? uid("att"),
      date: row.date,
      shiftCode: code,
      shiftRuleId: rule.id,
      punchIn: row.punchIn ?? null,
      punchOut: row.punchOut ?? null,
      isHoliday: Boolean(row.holiday),
      holidayPaid: Boolean(row.holidayPaid ?? false),
      holidayName: row.holidayName,
      isWeeklyOff: Boolean(row.weeklyOff),
      isLeave: Boolean(row.leave),
      leavePaid: Boolean(row.leavePaid ?? false),
      computed: {
        statusTags,
        workedMinutes: Number(row.workMinutes) || 0,
        lateMinutes: 0,
        overtimeMinutes: Number(row.overtimeMinutes) || 0,
        paidDayFraction: statusTags.includes("half-day") ? 0.5 : (statusTags.includes("present") || statusTags.includes("holiday")) ? 1 : 0,
        notes: row.notes ? [row.notes] : [],
      },
      isManuallyAdjusted: Boolean(row.manual),
      dailyEarningOverride: row.manualEarningOverride ? Number(row.dailyEarning) : undefined,
      notes: row.notes ?? "",
      history: [],
      original: row.original ? {
        punchIn: row.original.punchIn ?? null,
        punchOut: row.original.punchOut ?? null,
        shiftCode: row.shiftCode ?? null,
        computed: {
          statusTags: row.original.statuses ?? statusTags,
          workedMinutes: Number(row.original.workMinutes) || 0,
          lateMinutes: 0,
          overtimeMinutes: Number(row.original.overtimeMinutes) || 0,
          paidDayFraction: statusTags.includes("half-day") ? 0.5 : statusTags.includes("present") ? 1 : 0,
          notes: [],
        },
      } : undefined,
    };
  });
  return { ...s, attendanceRecords: migrated, salaryHistory: Array.isArray(anyState.salaryHistory) ? anyState.salaryHistory : s.salaryHistory };
}

interface Actions {
  hydrateDone: boolean;
  setHydrateDone: (v: boolean) => void;
  completeOnboarding: (patch: Partial<AppState["settings"]> & { sundayEnabled?: boolean }) => void;
  setTheme: (theme: AppState["settings"]["theme"]) => void;
  setEnergy: (date: string, energy: EnergyMode) => void;
  patchSettings: (patch: Partial<AppState["settings"]>) => void;
  patchShift: (patch: Partial<AppState["shift"]>) => void;
  patchSunday: (patch: Partial<AppState["sundayJob"]>) => void;
  patchExam: (patch: Partial<AppState["exam"]>) => void;
  addOverride: (ov: Omit<ShiftOverride, "id" | "createdAt">) => void;
  removeOverride: (id: string) => void;
  addCommitment: (c: Omit<Commitment, "id">) => void;
  removeCommitment: (id: string) => void;
  generateRange: (from: string, days?: number) => { changed: number; notes: string[] };
  setTaskStatus: (id: string, status: TaskStatus, extra?: Partial<Task>) => void;
  upsertTask: (task: Task) => string | null;
  rescheduleTask: (id: string, date: string, start: string, end: string, why: string) => void;
  togglePin: (id: string) => void;
  logSleep: (log: Omit<SleepLog, "id" | "minutes">) => void;
  logIncome: (e: Omit<IncomeEntry, "id">) => void;
  removeIncome: (id: string) => void;
  logWorkout: (w: Omit<WorkoutLog, "id">) => void;
  recordAttempt: (input: {
    questionId: string;
    topicId: string;
    subjectId: AppState["topics"][number]["subjectId"];
    given: string;
    correct: boolean;
    seconds: number;
    mode: AppState["attempts"][number]["mode"];
    stem: string;
    answer: string;
    explanation: string;
  }) => void;
  setTopicStatus: (id: string, status: TopicStatus) => void;
  addTopicMinutes: (id: string, minutes: number) => void;
  setTopicConfidence: (id: string, confidence: 1 | 2 | 3 | 4 | 5) => void;
  setTopicNotes: (id: string, notes: string) => void;
  addCustomQuestion: (q: PracticeQuestion) => void;
  addVocab: (w: Omit<VocabWord, "id" | "addedAt">) => void;
  addCurrentAffairs: (e: Omit<CurrentAffairsEntry, "id">) => void;
  resolveMistake: (id: string) => void;
  logTyping: (s: Omit<TypingSession, "id">) => void;
  addWeight: (date: string, kg: number) => void;
  markNotified: (key: string, at: string) => void;
  replaceState: (state: AppState) => void;
  resetScheduleSettings: () => void;
  logAudit: (kind: string, detail: string) => void;
  // Attendance + salary module
  punchIn: (date: string, time?: string) => void;
  punchOut: (date: string, time?: string) => void;
  saveAttendance: (date: string, patch: AttendancePatch, reason?: string, manualEdit?: boolean) => void;
  setAttendanceLeave: (date: string, isLeave: boolean, leavePaid: boolean) => void;
  correctAttendance: (id: string, patch: AttendancePatch, reason: string) => void;
  recalculateAllAttendance: () => number;
  clearAttendanceAdjustment: (id: string) => void;
  removeAttendanceRecord: (id: string) => void;
  saveSalarySnapshot: (month: string) => void;
  patchSalaryConfig: (patch: Partial<SalaryConfig>) => void;
  addShiftRule: (input: Partial<Omit<ShiftRule, "id">> & { name: string }) => string;
  updateShiftRule: (id: string, patch: Partial<Omit<ShiftRule, "id">>) => void;
  removeShiftRule: (id: string) => void;
  setActiveShiftRule: (id: string) => void;
  addHoliday: (input: Omit<HolidayDefinition, "id" | "source" | "verified"> & { verified?: boolean }) => void;
  updateHoliday: (id: string, patch: Partial<HolidayDefinition>) => void;
  removeHoliday: (id: string) => void;
  toggleHoliday: (id: string, enabled: boolean) => void;
}

export type Store = AppState & Actions;

const initial = createInitialState();

export const useAppStore = create<Store>()(
  persist(
    (set, get) => ({
      ...initial,
      hydrateDone: false,
      setHydrateDone: (v) => set({ hydrateDone: v }),
      logAudit: (kind, detail) =>
        set({
          auditLog: [
            { id: uid("aud"), at: new Date().toISOString(), kind, detail },
            ...get().auditLog,
          ].slice(0, 200),
        }),
      completeOnboarding: (patch) => {
        set((s) => ({
          onboardingComplete: true,
          settings: { ...s.settings, ...patch },
          sundayJob: {
            ...s.sundayJob,
            enabled: patch.sundayEnabled ?? s.sundayJob.enabled,
          },
        }));
        get().logAudit("onboarding", "Setup finished");
      },
      setTheme: (theme) => set((s) => ({ settings: { ...s.settings, theme } })),
      setEnergy: (date, energy) =>
        set((s) => ({ settings: { ...s.settings, energyToday: energy, energyDate: date } })),
      patchSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      patchShift: (patch) => {
        set((s) => ({ shift: { ...s.shift, ...patch } }));
        get().logAudit("shift", "Shift settings updated");
      },
      patchSunday: (patch) => set((s) => ({ sundayJob: { ...s.sundayJob, ...patch } })),
      patchExam: (patch) => set((s) => ({ exam: { ...s.exam, ...patch } })),
      addOverride: (ov) => {
        const row: ShiftOverride = { ...ov, id: uid("ov"), createdAt: new Date().toISOString() };
        set((s) => ({ overrides: [...s.overrides.filter((o) => !(o.date === ov.date && o.scope === ov.scope)), row] }));
        get().logAudit("override", `${ov.scope} ${ov.kind} on ${ov.date}`);
      },
      removeOverride: (id) => set((s) => ({ overrides: s.overrides.filter((o) => o.id !== id) })),
      addCommitment: (c) => set((s) => ({ commitments: [...s.commitments, { ...c, id: uid("cmt") }] })),
      removeCommitment: (id) => set((s) => ({ commitments: s.commitments.filter((c) => c.id !== id) })),
      generateRange: (from, days = 7) => {
        const notes: string[] = [];
        let changed = 0;
        let cursor = from;
        for (let i = 0; i < days; i++) {
          const plan = buildDayPlan(get(), cursor);
          notes.push(...plan.notes.map((n) => `${cursor}: ${n}`));
          const next = applyGeneratedPlan(get(), cursor, plan);
          if (next.length !== get().tasks.length || next.some((t, idx) => t.id !== get().tasks[idx]?.id)) {
            changed += plan.proposed.length;
            set({ tasks: next });
          } else {
            set({ tasks: next });
            changed += plan.proposed.length;
          }
          cursor = addDaysKey(cursor, 1);
        }
        get().logAudit("schedule", `Regenerated ${days} day(s) from ${from}`);
        return { changed, notes };
      },
      setTaskStatus: (id, status, extra) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, status, ...extra } : t)),
        })),
      upsertTask: (task) => {
        const conflict = detectConflict(task, get());
        if (conflict && !task.pinned) return conflict;
        set((s) => {
          const exists = s.tasks.some((t) => t.id === task.id);
          return {
            tasks: exists ? s.tasks.map((t) => (t.id === task.id ? task : t)) : [...s.tasks, task],
          };
        });
        return conflict;
      },
      rescheduleTask: (id, date, start, end, why) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? {
                  ...t,
                  date,
                  start,
                  end,
                  status: "rescheduled" as const,
                  userEdited: true,
                  rescheduleHistory: [
                    ...t.rescheduleHistory,
                    { at: new Date().toISOString(), from: `${t.date} ${t.start}`, to: `${date} ${start}`, why },
                  ],
                }
              : t,
          ),
        })),
      togglePin: (id) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t)) })),
      logSleep: (log) => {
        const minutes = elapsedMinutes(log.start, log.end);
        const row: SleepLog = { ...log, id: uid("slp"), minutes };
        set((s) => ({
          sleepLogs: [...s.sleepLogs.filter((x) => !(x.date === log.date && x.nap === log.nap)), row],
        }));
      },
      logIncome: (e) => set((s) => ({ income: [...s.income, { ...e, id: uid("inc") }] })),
      removeIncome: (id) => set((s) => ({ income: s.income.filter((i) => i.id !== id) })),
      logWorkout: (w) => set((s) => ({ workoutLogs: [...s.workoutLogs, { ...w, id: uid("wo") }] })),
      recordAttempt: (input) => {
        const at = new Date().toISOString();
        set((s) => {
          const topics = s.topics.map((t) =>
            t.id === input.topicId
              ? {
                  ...t,
                  questionsAttempted: t.questionsAttempted + 1,
                  questionsCorrect: t.questionsCorrect + (input.correct ? 1 : 0),
                  status: t.status === "not-started" ? ("practice" as const) : t.status,
                  minutesSpent: t.minutesSpent + Math.max(1, Math.round(input.seconds / 60)),
                }
              : t,
          );
          const attempts = [
            {
              id: uid("att"),
              questionId: input.questionId,
              topicId: input.topicId,
              subjectId: input.subjectId,
              given: input.given,
              correct: input.correct,
              at,
              seconds: input.seconds,
              mode: input.mode,
            },
            ...s.attempts,
          ].slice(0, 2000);
          const mistakes: MistakeEntry[] = input.correct
            ? s.mistakes
            : [
                {
                  id: uid("mst"),
                  questionId: input.questionId,
                  topicId: input.topicId,
                  stem: input.stem,
                  given: input.given,
                  answer: input.answer,
                  explanation: input.explanation,
                  at,
                  retryDate: addDaysKey(at.slice(0, 10), 3),
                  resolved: false,
                },
                ...s.mistakes,
              ];
          return { topics, attempts, mistakes };
        });
      },
      setTopicStatus: (id, status) => {
        const intervals = get().settings.studyGoals.revisionIntervals;
        const today = dateKeyInZone(new Date(), get().shift.timezone);
        set((s) => ({
          topics: s.topics.map((t) =>
            t.id === id
              ? {
                  ...t,
                  status,
                  nextRevision:
                    status === "completed" || status === "revision"
                      ? addDaysKey(today, intervals[0] ?? 1)
                      : t.nextRevision,
                }
              : t,
          ),
        }));
      },
      addTopicMinutes: (id, minutes) =>
        set((s) => ({
          topics: s.topics.map((t) => (t.id === id ? { ...t, minutesSpent: t.minutesSpent + minutes } : t)),
        })),
      setTopicConfidence: (id, confidence) =>
        set((s) => ({ topics: s.topics.map((t) => (t.id === id ? { ...t, confidence } : t)) })),
      setTopicNotes: (id, notes) =>
        set((s) => ({ topics: s.topics.map((t) => (t.id === id ? { ...t, notes } : t)) })),
      addCustomQuestion: (q) => set((s) => ({ customQuestions: [...s.customQuestions, q] })),
      addVocab: (w) =>
        set((s) => ({
          vocab: [...s.vocab, { ...w, id: uid("voc"), addedAt: new Date().toISOString() }],
        })),
      addCurrentAffairs: (e) => set((s) => ({ currentAffairs: [{ ...e, id: uid("ca") }, ...s.currentAffairs] })),
      resolveMistake: (id) =>
        set((s) => ({ mistakes: s.mistakes.map((m) => (m.id === id ? { ...m, resolved: true } : m)) })),
      logTyping: (sess) => set((s) => ({ typingSessions: [...s.typingSessions, { ...sess, id: uid("typ") }] })),
      addWeight: (date, kg) =>
        set((s) => ({
          weights: [...s.weights.filter((w) => w.date !== date), { id: uid("wt"), date, kg }],
        })),
      markNotified: (key, at) => set((s) => ({ lastNotified: { ...s.lastNotified, [key]: at } })),
      replaceState: (state) =>
        set((cur) => {
          // Old backups predate newer settings keys (e.g. settings.updates):
          // deep-merge settings/shift like hydration does, or screens that read
          // the new keys crash right after restore.
          const merged = {
            ...cur,
            ...state,
            settings: {
              ...cur.settings,
              ...state.settings,
              reminders: { ...cur.settings.reminders, ...state.settings?.reminders },
              updates: { ...cur.settings.updates, ...state.settings?.updates },
            },
            shift: { ...cur.shift, ...state.shift },
            sundayJob: { ...cur.sundayJob, ...state.sundayJob },
            holidays: mergeSeedHolidays(state.holidays ?? []),
          } as Store;
          return { ...healAttendanceRecords(merged), hydrateDone: true, topics: mergeTopics(state.topics) };
        }),
      resetScheduleSettings: () => {
        const d = defaultShiftSettings();
        const u = defaultUserSettings();
        set((s) => ({
          shift: d,
          sundayJob: { ...s.sundayJob, enabled: true, start: "09:00", end: "15:00", payInr: 500 },
          overrides: [],
          commitments: [],
          settings: {
            ...s.settings,
            sleepTargetHours: u.sleepTargetHours,
            minSleepHours: u.minSleepHours,
            studyGoals: u.studyGoals,
            energyToday: "normal",
          },
        }));
        get().logAudit("reset", "Schedule settings reset; study history kept");
      },
      punchIn: (date, time) => {
        const now = get();
        const t = time ?? formatClock(new Date(), now.shift.timezone);
        now.saveAttendance(date, { punchIn: t }, "Punch in", false);
      },
      punchOut: (date, time) => {
        const now = get();
        const t = time ?? formatClock(new Date(), now.shift.timezone);
        // Overnight (C) shift: the punch-out happens on the NEXT calendar day, so it
        // belongs to yesterday's still-open record, not to a brand-new empty day.
        const open = findOpenOvernightRecord(now, date);
        if (open) {
          now.saveAttendance(open.date, { punchOut: t }, "Punch out", false);
          return;
        }
        now.saveAttendance(date, { punchOut: t }, "Punch out", false);
      },
      saveAttendance: (date, patch, reason = "Manual attendance edit", manualEdit = true) => {
        const s = get();
        const existing = s.attendanceRecords.find((r) => r.date === date);
        const next = applyAttendancePatch({ existing, date, patch, state: s, reason, manualEdit });
        const rows = existing ? s.attendanceRecords.map((r) => (r.id === existing.id ? next : r)) : [...s.attendanceRecords, next];
        set({ attendanceRecords: rows });
        get().logAudit("attendance", `${existing ? "Edited" : "Added"} ${date}${reason ? ` — ${reason}` : ""}`);
      },
      setAttendanceLeave: (date, isLeave, leavePaid) => {
        get().saveAttendance(date, { isLeave, leavePaid }, isLeave ? "Marked leave" : "Cleared leave", true);
      },
      correctAttendance: (id, patch, reason) => {
        const existing = get().attendanceRecords.find((r) => r.id === id);
        if (!existing) return;
        get().saveAttendance(existing.date, { ...patch }, reason || "Manual attendance edit", true);
      },
      recalculateAllAttendance: () => {
        const s = get();
        const rows = s.attendanceRecords.map((r) => {
          try { return rederiveRecord(s, r); } catch { return r; }
        });
        set({ attendanceRecords: rows });
        get().logAudit("attendance", `Recalculated ${rows.length} attendance record(s)`);
        return rows.length;
      },
      clearAttendanceAdjustment: (id) => {
        const s = get();
        const existing = s.attendanceRecords.find((r) => r.id === id);
        if (!existing) return;
        const { rule, code, forceWorkingDay } = ruleForDate(s, existing.date, undefined);
        const cleared = clearManualAdjustment({ ...existing, shiftCode: code, shiftRuleId: rule.id, original: undefined }, rule, s.holidays, { forceWorkingDay });
        set({ attendanceRecords: s.attendanceRecords.map((r) => (r.id === id ? cleared : r)) });
        get().logAudit("attendance", `Reverted ${existing.date} to automatic calculation`);
      },
      removeAttendanceRecord: (id) => set((s) => ({ attendanceRecords: s.attendanceRecords.filter((r) => r.id !== id) })),
      saveSalarySnapshot: (month) => {
        const current = get();
        const normalized = month.length === 7 ? month : month.slice(0, 7);
        const days = new Date(Number(normalized.slice(0, 4)), Number(normalized.slice(5, 7)), 0).getDate();
        const breakdown = computeMonthlySalaryFromRecords(normalized, current.attendanceRecords, days, current.salaryConfig, current);
        const snapshot = { month: normalized, savedAt: new Date().toISOString(), breakdown, salaryConfig: structuredClone(current.salaryConfig), shiftRules: structuredClone(current.shiftRules) };
        set({ salaryHistory: [...current.salaryHistory.filter((x) => x.month !== normalized), snapshot] });
        get().logAudit("salary", `Saved salary history for ${normalized}`);
      },
      patchSalaryConfig: (patch) => {
        const normalizedPatch = { ...patch, otHoursAllowedPerDay: 2 };
        set((s) => ({ salaryConfig: { ...s.salaryConfig, ...normalizedPatch } }));
        get().logAudit("salary", "Salary settings updated");
      },
      addShiftRule: (input) => {
        const rule = createShiftRule({ ...input, maxOvertimeMinutes: 120, otStartsAfterMinutes: 0 });
        set((s) => ({ shiftRules: [...s.shiftRules, rule] }));
        return rule.id;
      },
      updateShiftRule: (id, patch) => {
        const normalizedPatch = { ...patch, maxOvertimeMinutes: 120, otStartsAfterMinutes: 0 };
        set((s) => ({ shiftRules: s.shiftRules.map((r) => (r.id === id ? { ...r, ...normalizedPatch } : r)) }));
        // Recompute every non-manually-adjusted record so shift-rule edits (e.g. a
        // changed half-day threshold) apply retroactively, exactly like the spec asks.
        const s = get();
        const rule = s.shiftRules.find((r) => r.id === id);
        if (!rule) return;
        set({
          attendanceRecords: s.attendanceRecords.map((r) => rederiveRecord(s, r)),
        });
        get().logAudit("shift-rule", `Shift rule "${rule.name}" updated`);
      },
      removeShiftRule: (id) =>
        set((s) => {
          if (s.shiftRules.length <= 1) return s;
          const shiftRules = s.shiftRules.filter((r) => r.id !== id);
          const activeShiftRuleId = s.activeShiftRuleId === id ? shiftRules[0]!.id : s.activeShiftRuleId;
          return { shiftRules, activeShiftRuleId };
        }),
      setActiveShiftRule: (id) => set({ activeShiftRuleId: id }),
      addHoliday: (input) => {
        const holiday = createCustomHoliday(input);
        set((s) => ({ holidays: [...s.holidays, holiday] }));
        get().logAudit("holiday", `Added holiday "${holiday.name}"`);
      },
      updateHoliday: (id, patch) => set((s) => ({ holidays: s.holidays.map((h) => (h.id === id ? { ...h, ...patch } : h)) })),
      removeHoliday: (id) => set((s) => ({ holidays: s.holidays.filter((h) => h.id !== id) })),
      toggleHoliday: (id, enabled) => set((s) => ({ holidays: s.holidays.map((h) => (h.id === id ? { ...h, enabled } : h)) })),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => {
        const {
          hydrateDone: _h,
          setHydrateDone: _a,
          completeOnboarding: _b,
          setTheme: _c,
          setEnergy: _d,
          patchSettings: _e,
          patchShift: _f,
          patchSunday: _g,
          patchExam: _h2,
          addOverride: _i,
          removeOverride: _j,
          addCommitment: _k,
          removeCommitment: _l,
          generateRange: _m,
          setTaskStatus: _n,
          upsertTask: _o,
          rescheduleTask: _p,
          togglePin: _q,
          logSleep: _r,
          logIncome: _s,
          removeIncome: _t,
          logWorkout: _u,
          recordAttempt: _v,
          setTopicStatus: _w,
          addTopicMinutes: _x,
          setTopicConfidence: _y,
          setTopicNotes: _z,
          addCustomQuestion: _aa,
          addVocab: _ab,
          addCurrentAffairs: _ac,
          resolveMistake: _ad,
          logTyping: _ae,
          addWeight: _af,
          markNotified: _ag,
          replaceState: _ah,
          resetScheduleSettings: _ai,
          logAudit: _aj,
          punchIn: _ak,
          punchOut: _al,
          saveAttendance: _attSave,
          setAttendanceLeave: _am,
          correctAttendance: _an,
          clearAttendanceAdjustment: _ao,
          removeAttendanceRecord: _ap,
          patchSalaryConfig: _aq,
          addShiftRule: _ar,
          updateShiftRule: _as,
          removeShiftRule: _at,
          setActiveShiftRule: _au,
          addHoliday: _av,
          updateHoliday: _aw,
          removeHoliday: _ax,
          toggleHoliday: _ay,
          saveSalarySnapshot: _saveSalarySnapshot,
          recalculateAllAttendance: _recalcAll,
          ...data
        } = s;
        return data;
      },
      version: 4,
      // v2: shift rotation became WEEKLY. Plans generated earlier used the old daily rotation, so
      // drop untouched auto-generated future tasks; the app regenerates them on next launch.
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<AppState> & { attendance?: any[]; salaryHistory?: any[]; shiftRule?: any };
        if (version < 2 && Array.isArray(p.tasks)) {
          const today = dateKeyInZone(new Date(), p.shift?.timezone || "Asia/Kolkata");
          p.tasks = p.tasks.filter((t) => !(t.generated && !t.userEdited && !t.pinned && t.status === "upcoming" && t.date >= today));
        }
        if (Array.isArray(p.attendance) && !Array.isArray(p.attendanceRecords)) {
          // Legacy v3/v4 payroll schema. It is normalized during merge below.
          p.attendanceRecords = [];
        }
        p.salaryHistory ??= [];
        return p as Store;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        if (Array.isArray(p.shiftRules)) {
          p.shiftRules = p.shiftRules.map((r) => ({ ...r, maxOvertimeMinutes: 120, otStartsAfterMinutes: 0 }));
        }
        if (p.salaryConfig) {
          p.salaryConfig = { ...p.salaryConfig, otHoursAllowedPerDay: 2 };
        }
        const merged: Store = {
          ...current,
          ...p,
          settings: {
            ...current.settings,
            ...p.settings,
            reminders: { ...current.settings.reminders, ...p.settings?.reminders },
            updates: { ...current.settings.updates, ...p.settings?.updates },
          },
          shift: { ...current.shift, ...p.shift },
          sundayJob: { ...current.sundayJob, ...p.sundayJob },
          salaryConfig: {
            ...current.salaryConfig,
            ...p.salaryConfig,
            epf: { ...current.salaryConfig.epf, ...p.salaryConfig?.epf },
            esi: { ...current.salaryConfig.esi, ...p.salaryConfig?.esi },
            canteen: { ...current.salaryConfig.canteen, ...p.salaryConfig?.canteen },
            lwf: { ...current.salaryConfig.lwf, ...p.salaryConfig?.lwf },
            otherDeductions: p.salaryConfig?.otherDeductions ?? current.salaryConfig.otherDeductions,
            weeklyOffPaid: Boolean(p.salaryConfig?.weeklyOffPaid ?? current.salaryConfig.weeklyOffPaid),
          },
          exam: { ...current.exam, ...p.exam },
          topics: mergeTopics(p.topics ?? current.topics),
          salaryHistory: p.salaryHistory ?? current.salaryHistory,
        };
        // Bring forward the richer v4 attendance schema if this browser already
        // contains data from the previous ShiftLife payroll implementation.
        const normalized = normalizeLegacyAttendance(merged);
        const existingRules = normalized.shiftRules?.length ? normalized.shiftRules : [];
        const fallbackRules = defaultShiftRules();
        const rules = fallbackRules.map((fallback, i) => {
          const existing = existingRules.find((r) => r.code === fallback.code) ?? existingRules[i];
          return existing ? { ...fallback, ...existing, code: fallback.code } : fallback;
        });
        normalized.shiftRules = rules;
        normalized.activeShiftRuleId = normalized.activeShiftRuleId && rules.some((r) => r.id === normalized.activeShiftRuleId) ? normalized.activeShiftRuleId : rules[0]!.id;
        // Self-heal on every app start (see healAttendanceRecords).
        return healAttendanceRecords(normalized);
      },
    },
  ),
);

export function todayKeyFromStore(): string {
  const tz = useAppStore.getState().shift.timezone || "Asia/Kolkata";
  return dateKeyInZone(new Date(), tz);
}
