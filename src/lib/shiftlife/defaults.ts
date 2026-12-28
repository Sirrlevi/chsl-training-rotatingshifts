import { DEFAULT_CYCLE_START, DEFAULT_SEQUENCE, defaultShiftHours } from "./shifts";
import { DEFAULT_TZ } from "./time";
import type {
  AppState,
  ExamTracker,
  ShiftSettings,
  SundayJobConfig,
  UserSettings,
} from "./types";
import { seedTopics } from "./content/syllabus";
import { seedCurrentAffairs } from "./content/gk";
import { defaultShiftRules } from "./shift-rules";
import { seedHolidays } from "./holidays";
import { defaultSalaryConfig } from "./salary-engine";

export function defaultUserSettings(): UserSettings {
  return {
    name: "",
    language: "both",
    theme: "dark",
    sleepTargetHours: 7.5,
    minSleepHours: 6,
    defaultSleepStart: "22:30",
    energyToday: "normal",
    energyDate: "",
    workoutPaused: false,
    injured: false,
    trackWeight: false,
    examDate: "",
    studyGoals: {
      dailyMinutes: 90,
      weeklyMinutes: 540,
      minDayMinutes: 25,
      subjects: {
        maths: 35,
        reasoning: 20,
        english: 20,
        gk: 15,
        computer: 10,
        typing: 15,
      },
      revisionIntervals: [1, 3, 7, 14, 30],
    },
    typing: {
      englishWpm: 35,
      hindiWpm: 30,
      accuracy: 92,
      language: "en",
    },
    reminders: {
      enabled: true,
      study: true,
      typing: true,
      workout: true,
      shiftStart: true,
      sleepWindDown: true,
      revision: true,
      deadlines: true,
      missingPunch: true,
      overtimeAlert: true,
      salarySummary: true,
      quietStart: "00:30",
      quietEnd: "05:30",
      snoozeMinutes: 10,
      shiftLeadMinutes: 60,
      windDownLeadMinutes: 30,
    },
    updates: { autoCheck: true, autoDownload: true, lastCheckedAt: "", lastNotifiedTag: "" },
    askBeforeMajorScheduleChange: true,
  };
}

export function defaultShiftSettings(): ShiftSettings {
  return {
    cycleStart: DEFAULT_CYCLE_START,
    sequence: [...DEFAULT_SEQUENCE],
    hours: defaultShiftHours(),
    skipWeekdays: [0],
    timezone: DEFAULT_TZ,
    commuteMinutes: 40,
    prepMinutes: 30,
    bufferMinutes: 10,
    mealBreakfast: "08:00",
    mealLunch: "14:30",
    mealDinner: "20:30",
    mealMinutes: 25,
  };
}

export function defaultSundayJob(): SundayJobConfig {
  return {
    enabled: true,
    title: "Sunday job",
    start: "09:00",
    end: "15:00",
    payInr: 500,
    skipDates: [],
  };
}

export function defaultExam(): ExamTracker {
  return {
    examName: "SSC CHSL",
    noticeUrl: "https://ssc.gov.in",
    noticeStatus: "Not verified — check ssc.gov.in",
    applicationStatus: "Not set",
    applicationDeadline: "",
    admitCardStatus: "Not set",
    examCity: "",
    examDate: "",
    resultStatus: "Not set",
    notes: "Do not treat any date here as an official SSC notice until you verify it yourself.",
    lastVerified: "",
  };
}

export function createInitialState(): AppState {
  return {
    version: 1,
    onboardingComplete: false,
    settings: defaultUserSettings(),
    shift: defaultShiftSettings(),
    sundayJob: defaultSundayJob(),
    overrides: [],
    commitments: [],
    tasks: [],
    topics: seedTopics(),
    attempts: [],
    mistakes: [],
    vocab: [],
    currentAffairs: seedCurrentAffairs(),
    customQuestions: [],
    typingSessions: [],
    workoutLogs: [],
    sleepLogs: [],
    income: [
      {
        id: "inc_salary_seed",
        date: "2026-09-01",
        kind: "salary",
        amount: 15000,
        note: "YKK factory, including typical OT (editable)",
      },
    ],
    weights: [],
    exam: defaultExam(),
    auditLog: [],
    notes: [],
    lastNotified: {},
    shiftRules: defaultShiftRules(),
    activeShiftRuleId: "shift_a",
    holidays: seedHolidays(),
    attendanceRecords: [],
    salaryConfig: defaultSalaryConfig(),
    salaryHistory: [],
  };
}
