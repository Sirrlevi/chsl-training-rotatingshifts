import type { AttendanceRecord, HolidayDefinition, SalaryConfig, SalaryHistoryRecord, ShiftRule } from "./attendance-types";

export type ShiftCode = "A" | "B" | "C";
export type DayKind = ShiftCode | "OFF" | "LEAVE";
export type OverrideScope = "single" | "reset-future";
export type EnergyMode = "sick" | "exhausted" | "low" | "normal" | "high";
export type TaskStatus =
  | "upcoming"
  | "in-progress"
  | "completed"
  | "partial"
  | "skipped"
  | "rescheduled";
export type TaskCategory =
  | "study"
  | "typing"
  | "workout"
  | "sleep"
  | "meal"
  | "commute"
  | "work"
  | "personal"
  | "revision"
  | "exam"
  | "admin";
export type TopicStatus = "not-started" | "learning" | "practice" | "revision" | "completed";
export type SubjectId =
  | "maths"
  | "reasoning"
  | "english"
  | "gk"
  | "computer"
  | "typing";
export type QuestionSource = "generated" | "user" | "verified-pyq";
export type ThemeMode = "dark" | "light";
export type BlockKind =
  | "work"
  | "sunday-job"
  | "sleep"
  | "nap"
  | "commute"
  | "prep"
  | "meal"
  | "buffer"
  | "commitment"
  | "recovery";

export interface ShiftHours {
  start: string;
  end: string;
  overnight: boolean;
}

export interface ShiftSettings {
  cycleStart: string;
  sequence: ShiftCode[];
  hours: Record<ShiftCode, ShiftHours>;
  skipWeekdays: number[];
  timezone: string;
  commuteMinutes: number;
  prepMinutes: number;
  bufferMinutes: number;
  mealBreakfast: string;
  mealLunch: string;
  mealDinner: string;
  mealMinutes: number;
}

export interface SundayJobConfig {
  enabled: boolean;
  title: string;
  start: string;
  end: string;
  payInr: number;
  skipDates: string[];
}

export interface ShiftOverride {
  id: string;
  date: string;
  kind: DayKind | "OT";
  scope: OverrideScope;
  start?: string;
  end?: string;
  extraMinutes?: number;
  note: string;
  createdAt: string;
}

export interface TimeBlock {
  id: string;
  date: string;
  start: string;
  end: string;
  kind: BlockKind;
  title: string;
  locked: boolean;
  note?: string;
}

export interface FreeWindow {
  date: string;
  start: string;
  end: string;
  minutes: number;
  score: number;
  reason: string;
}

export interface Task {
  id: string;
  title: string;
  category: TaskCategory;
  date: string;
  start: string;
  end: string;
  plannedMinutes: number;
  actualMinutes?: number;
  priority: 1 | 2 | 3;
  status: TaskStatus;
  notes: string;
  repeats: boolean;
  recurrence?: string;
  sourceId?: string;
  generated: boolean;
  pinned: boolean;
  skipReason?: string;
  rescheduleHistory: { at: string; from: string; to: string; why: string }[];
  subjectId?: SubjectId;
  topicId?: string;
  explanation?: string;
  userEdited: boolean;
}

export interface Commitment {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  repeatsWeekly: boolean;
  weekday?: number;
  blocked: boolean;
  notes: string;
}

export interface SyllabusTopic {
  id: string;
  subjectId: SubjectId;
  title: string;
  chapter: string;
  order: number;
  beginner: boolean;
  status: TopicStatus;
  minutesSpent: number;
  questionsAttempted: number;
  questionsCorrect: number;
  confidence: 1 | 2 | 3 | 4 | 5;
  nextRevision: string | null;
  notes: string;
}

export interface LessonExample {
  prompt: string;
  steps: string[];
  answer: string;
}

export interface Lesson {
  id: string;
  topicId: string;
  title: string;
  body: string;
  examples: LessonExample[];
}

export interface PracticeQuestion {
  id: string;
  topicId: string;
  subjectId: SubjectId;
  stem: string;
  options?: string[];
  answer: string;
  explanation: string;
  difficulty: 1 | 2 | 3;
  source: QuestionSource;
  hindiStem?: string;
  tags: string[];
}

export interface QuestionAttempt {
  id: string;
  questionId: string;
  topicId: string;
  subjectId: SubjectId;
  given: string;
  correct: boolean;
  at: string;
  seconds: number;
  mode: "learn" | "practice" | "timed" | "test" | "mock" | "revision";
}

export interface MistakeEntry {
  id: string;
  questionId: string;
  topicId: string;
  stem: string;
  given: string;
  answer: string;
  explanation: string;
  at: string;
  retryDate: string;
  resolved: boolean;
}

export interface VocabWord {
  id: string;
  word: string;
  meaning: string;
  example: string;
  addedAt: string;
  nextRevision: string | null;
  mastered: boolean;
}

export interface CurrentAffairsEntry {
  id: string;
  title: string;
  body: string;
  source: string;
  date: string;
  topic: string;
}

export interface TypingSession {
  id: string;
  at: string;
  language: "en" | "hi";
  minutes: number;
  targetChars: number;
  typedChars: number;
  correctChars: number;
  errors: number;
  backspaces: number;
  wpm: number;
  accuracy: number;
  passageId: string;
  timed: boolean;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  equipment: "bodyweight" | "dumbbell" | "barbell";
  sets: number;
  reps: string;
  restSec: number;
  notes: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  focus: string;
  minutes: number;
  energy: EnergyMode[];
  exercises: WorkoutExercise[];
}

export interface WorkoutLog {
  id: string;
  date: string;
  templateId: string;
  title: string;
  completed: boolean;
  reduced: boolean;
  durationMin: number;
  setsCompleted: number;
  notes: string;
  entries: { exerciseId: string; sets: number; reps: string; weightKg?: number }[];
}

export interface SleepLog {
  id: string;
  date: string;
  start: string;
  end: string;
  nap: boolean;
  minutes: number;
  energy: 1 | 2 | 3 | 4 | 5;
  fatigue: 1 | 2 | 3 | 4 | 5;
  notes: string;
}

export interface IncomeEntry {
  id: string;
  date: string;
  kind: "salary" | "overtime" | "sunday" | "other";
  amount: number;
  note: string;
}

export interface WeightEntry {
  id: string;
  date: string;
  kg: number;
}

export interface ExamTracker {
  examName: string;
  noticeUrl: string;
  noticeStatus: string;
  applicationStatus: string;
  applicationDeadline: string;
  admitCardStatus: string;
  examCity: string;
  examDate: string;
  resultStatus: string;
  notes: string;
  lastVerified: string;
}

export interface ReminderPrefs {
  enabled: boolean;
  study: boolean;
  typing: boolean;
  workout: boolean;
  shiftStart: boolean;
  sleepWindDown: boolean;
  revision: boolean;
  deadlines: boolean;
  missingPunch: boolean;
  overtimeAlert: boolean;
  salarySummary: boolean;
  quietStart: string;
  quietEnd: string;
  snoozeMinutes: number;
  shiftLeadMinutes: number;
  windDownLeadMinutes: number;
}

export interface StudyGoals {
  dailyMinutes: number;
  weeklyMinutes: number;
  minDayMinutes: number;
  subjects: Record<SubjectId, number>;
  revisionIntervals: number[];
}

export interface TypingTargets {
  englishWpm: number;
  hindiWpm: number;
  accuracy: number;
  language: "en" | "hi";
}

export interface AuditEntry {
  id: string;
  at: string;
  kind: string;
  detail: string;
}

export interface UpdatePrefs {
  /** Check GitHub Releases for a new APK on app launch. */
  autoCheck: boolean;
  /** Download a found update automatically (install still needs a tap). */
  autoDownload: boolean;
  lastCheckedAt: string;
  lastNotifiedTag: string;
}

export interface UserSettings {
  name: string;
  language: "en" | "hi" | "both";
  theme: ThemeMode;
  sleepTargetHours: number;
  minSleepHours: number;
  defaultSleepStart: string;
  energyToday: EnergyMode;
  energyDate: string;
  workoutPaused: boolean;
  injured: boolean;
  trackWeight: boolean;
  examDate: string;
  studyGoals: StudyGoals;
  typing: TypingTargets;
  reminders: ReminderPrefs;
  updates: UpdatePrefs;
  askBeforeMajorScheduleChange: boolean;
}

export interface AppState {
  version: number;
  onboardingComplete: boolean;
  settings: UserSettings;
  shift: ShiftSettings;
  sundayJob: SundayJobConfig;
  overrides: ShiftOverride[];
  commitments: Commitment[];
  tasks: Task[];
  topics: SyllabusTopic[];
  attempts: QuestionAttempt[];
  mistakes: MistakeEntry[];
  vocab: VocabWord[];
  currentAffairs: CurrentAffairsEntry[];
  customQuestions: PracticeQuestion[];
  typingSessions: TypingSession[];
  workoutLogs: WorkoutLog[];
  sleepLogs: SleepLog[];
  income: IncomeEntry[];
  weights: WeightEntry[];
  exam: ExamTracker;
  auditLog: AuditEntry[];
  notes: { id: string; topicId: string; body: string; updatedAt: string }[];
  lastNotified: Record<string, string>;
  // Attendance + salary module (see ./attendance-types.ts for the shapes).
  shiftRules: ShiftRule[];
  activeShiftRuleId: string;
  holidays: HolidayDefinition[];
  attendanceRecords: AttendanceRecord[];
  salaryConfig: SalaryConfig;
  salaryHistory: SalaryHistoryRecord[];
}

export interface ResolvedShift {
  date: string;
  kind: DayKind;
  code: ShiftCode | null;
  start: string | null;
  end: string | null;
  endDate: string | null;
  overnight: boolean;
  label: string;
  override: ShiftOverride | null;
  sundayJob: boolean;
}
