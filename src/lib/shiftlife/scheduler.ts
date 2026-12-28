import { uid } from "@/lib/utils";
import { pickWorkout } from "./content/workouts";
import {
  fitInWindows,
  hmSpan,
  invertSpans,
  mergeSpans,
  type MinuteSpan,
  subtractSpan,
} from "./intervals";
import { consecutiveNightShifts, resolveShift, workIntervalsOnDate } from "./shifts";
import { addDaysKey, elapsedMinutes, formatHm, parseHm, weekdayKey } from "./time";
import type {
  AppState,
  Commitment,
  EnergyMode,
  FreeWindow,
  SubjectId,
  SyllabusTopic,
  Task,
  TimeBlock,
} from "./types";

export interface DayPlan {
  date: string;
  blocks: TimeBlock[];
  windows: FreeWindow[];
  proposed: Task[];
  notes: string[];
  availableStudyMinutes: number;
  transition: string | null;
  loadMode: "minimum" | "normal" | "push";
}

const SUBJECT_ORDER: SubjectId[] = ["maths", "reasoning", "english", "gk", "computer", "typing"];

function energyFor(state: AppState, date: string): EnergyMode {
  if (state.settings.energyDate === date) return state.settings.energyToday;
  const sleep = state.sleepLogs.find((s) => s.date === date && !s.nap);
  if (sleep && sleep.fatigue >= 4) return "exhausted";
  if (sleep && sleep.energy <= 2) return "low";
  return "normal";
}

function loadMinutes(energy: EnergyMode, goals: AppState["settings"]["studyGoals"], minDay: boolean): number {
  if (minDay) return goals.minDayMinutes;
  const table: Record<EnergyMode, number> = {
    sick: Math.min(15, goals.minDayMinutes),
    exhausted: Math.round(goals.minDayMinutes * 1.1),
    low: Math.round(goals.dailyMinutes * 0.55),
    normal: goals.dailyMinutes,
    high: Math.round(goals.dailyMinutes * 1.25),
  };
  return table[energy];
}

function sleepTargetForTomorrow(
  tomorrowKind: string,
  settings: AppState["settings"],
  shift: AppState["shift"],
): { start: number; end: number } | null {
  const target = Math.round(settings.sleepTargetHours * 60);
  if (tomorrowKind === "A") {
    const work = parseHm(shift.hours.A.start);
    const wake = work - shift.commuteMinutes - shift.prepMinutes - shift.bufferMinutes;
    const start = wake - target;
    return { start: (start + 1440) % 1440, end: (wake + 1440) % 1440 };
  }
  if (tomorrowKind === "B") {
    return { start: parseHm("23:00"), end: parseHm("07:00") };
  }
  if (tomorrowKind === "C") {
    return { start: parseHm("23:30"), end: parseHm("08:00") };
  }
  return { start: parseHm(settings.defaultSleepStart), end: (parseHm(settings.defaultSleepStart) + target) % 1440 };
}

function mealSlot(preferred: string, duration: number, blocked: MinuteSpan[]): MinuteSpan | null {
  const start = parseHm(preferred);
  const candidate: MinuteSpan = { start, end: start + duration, title: "Meal", kind: "meal" };
  const hit = blocked.some((b) => b.start < candidate.end && candidate.start < b.end);
  if (!hit && start + duration <= 1440) return candidate;
  const gaps = invertSpans(blocked);
  const fit = fitInWindows(
    gaps.filter((g) => g.end - g.start >= duration),
    duration,
    start,
  );
  if (!fit) return null;
  return { start: fit.start, end: fit.end, title: "Meal", kind: "meal" };
}

function transitionNote(prevCode: string | null, todayCode: string | null): string | null {
  if (prevCode === "C" && todayCode === "B") {
    return "C→B: morning is recovery sleep. Do not schedule study until after sleep. This is a minimum-load day.";
  }
  if (prevCode === "B" && todayCode === "A") {
    return "B→A: overnight gap is short. Protect sleep; skip optional work if you slept under target.";
  }
  if (prevCode === "C" && todayCode === "C") {
    return "Consecutive night shifts. Guard recovery sleep. No study immediately after the shift.";
  }
  if (todayCode === "A") {
    return "A shift: no early-morning study. Use the afternoon/evening only if you still have energy.";
  }
  if (todayCode === "B") {
    return "B shift: morning is the study window. Do not pile work after 22:00 if you still need commute and sleep.";
  }
  if (todayCode === "C") {
    return "C shift: keep a late-afternoon nap if you can. Never auto-schedule study right after 06:00.";
  }
  return null;
}

function scoreWindow(w: MinuteSpan, ctx: { code: string | null; energy: EnergyMode; afterNight: boolean }): number {
  const mid = (w.start + w.end) / 2;
  let score = w.end - w.start;
  if (ctx.afterNight && mid < 13 * 60) score -= 200;
  if (ctx.code === "A" && mid < 14 * 60) score -= 80;
  if (ctx.code === "B" && mid > 22 * 60) score -= 120;
  if (ctx.code === "C" && mid > 20 * 60) score -= 60;
  if (ctx.code === "B" && mid >= 8 * 60 && mid <= 12 * 60) score += 40;
  if (ctx.code === "A" && mid >= 15 * 60 && mid <= 20 * 60) score += 40;
  if (ctx.energy === "exhausted" || ctx.energy === "sick") score -= 30;
  return score;
}

function topicQueue(topics: SyllabusTopic[], date: string, missedBias: SubjectId[]): SyllabusTopic[] {
  const due = topics.filter((t) => t.nextRevision && t.nextRevision <= date && t.status !== "not-started");
  const weak = topics
    .filter((t) => t.questionsAttempted >= 4)
    .filter((t) => t.questionsCorrect / t.questionsAttempted < 0.6)
    .sort((a, b) => a.questionsCorrect / a.questionsAttempted - b.questionsCorrect / b.questionsAttempted);
  const nextNew = [...topics]
    .filter((t) => t.status === "not-started" || t.status === "learning")
    .sort((a, b) => a.order - b.order);
  const practice = topics.filter((t) => t.status === "practice" || t.status === "revision");
  const ordered: SyllabusTopic[] = [];
  const seen = new Set<string>();
  const push = (list: SyllabusTopic[]) => {
    for (const t of list) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      ordered.push(t);
    }
  };
  push(due);
  push(weak);
  for (const s of missedBias) {
    push(nextNew.filter((t) => t.subjectId === s));
  }
  push(nextNew);
  push(practice);
  return ordered;
}

function commitmentsOn(date: string, list: Commitment[]): Commitment[] {
  const wd = weekdayKey(date);
  return list.filter((c) => c.date === date || (c.repeatsWeekly && c.weekday === wd));
}

export function buildDayPlan(state: AppState, date: string): DayPlan {
  const notes: string[] = [];
  const energy = energyFor(state, date);
  const today = resolveShift(date, state.shift, state.overrides, state.sundayJob);
  const yesterday = resolveShift(addDaysKey(date, -1), state.shift, state.overrides, state.sundayJob);
  const tomorrow = resolveShift(addDaysKey(date, 1), state.shift, state.overrides, state.sundayJob);
  const afterNight = yesterday.code === "C";
  const nights = consecutiveNightShifts(date, state.shift, state.overrides, state.sundayJob);
  const trans = transitionNote(yesterday.code, today.code);
  if (trans) notes.push(trans);
  if (nights >= 2) notes.push(`${nights} night shifts in a row including today.`);

  const minDay =
    energy === "sick" ||
    energy === "exhausted" ||
    (yesterday.code === "C" && today.code === "B") ||
    (yesterday.code === "B" && today.code === "A" && energy !== "high");

  const load = loadMinutes(energy, state.settings.studyGoals, minDay);
  const loadMode: DayPlan["loadMode"] = minDay ? "minimum" : energy === "high" ? "push" : "normal";

  let blocked: MinuteSpan[] = [];
  const blocks: TimeBlock[] = [];

  const addBlock = (span: MinuteSpan, extra?: Partial<TimeBlock>) => {
    if (span.end <= span.start) return;
    blocked.push(span);
    blocks.push({
      id: uid("blk"),
      date,
      start: formatHm(span.start),
      end: span.end >= 1440 ? "24:00" : formatHm(span.end),
      kind: (span.kind as TimeBlock["kind"]) ?? "commitment",
      title: span.title,
      locked: span.locked !== false,
      note: extra?.note,
    });
  };

  for (const w of workIntervalsOnDate(date, state.shift, state.overrides, state.sundayJob)) {
    addBlock(span(w.start, w.end, w.title, w.kind === "sunday-job" ? "sunday-job" : "work"));
  }

  const commute = state.shift.commuteMinutes;
  const prep = state.shift.prepMinutes;
  const buffer = state.shift.bufferMinutes;

  if (today.code && today.start && !today.overnight) {
    const workStart = parseHm(today.start);
    const workEnd = parseHm(today.end ?? today.start);
    addBlock(spanMin(workStart - commute - prep - buffer, workStart - commute - buffer, "Get ready", "prep"));
    addBlock(spanMin(workStart - commute, workStart, "Commute", "commute"));
    addBlock(spanMin(workEnd, workEnd + commute, "Commute home", "commute"));
  }
  if (today.code === "C" && today.start) {
    const workStart = parseHm(today.start);
    addBlock(spanMin(workStart - commute - prep - buffer, workStart - commute - buffer, "Get ready", "prep"));
    addBlock(spanMin(workStart - commute, workStart, "Commute", "commute"));
  }
  if (yesterday.code === "C" && yesterday.end) {
    const end = parseHm(yesterday.end);
    addBlock(spanMin(end, end + commute, "Commute home", "commute"));
    const recStart = end + commute + buffer;
    let recEnd = recStart + Math.round(state.settings.sleepTargetHours * 60);
    if (today.code === "B" && today.start) {
      const mustWake = parseHm(today.start) - commute - prep - buffer;
      recEnd = Math.min(recEnd, mustWake);
      notes.push("Recovery sleep is cut to make B shift. Optional study is dropped, sleep is not.");
    }
    recEnd = Math.max(recEnd, recStart + Math.round(state.settings.minSleepHours * 60));
    addBlock(spanMin(recStart, recEnd, "Recovery sleep", "recovery"));
    notes.push("No study is placed immediately after the night shift.");
  }

  const sleepLog = state.sleepLogs.find((s) => s.date === date && !s.nap);
  if (sleepLog) {
    const start = parseHm(sleepLog.start);
    const end = parseHm(sleepLog.end);
    if (end > start) addBlock(spanMin(start, end, "Logged sleep", "sleep"));
    else {
      addBlock(spanMin(0, end, "Logged sleep", "sleep"));
    }
  } else {
    const plan = sleepTargetForTomorrow(today.code ?? tomorrow.kind, state.settings, state.shift);
    if (plan && today.code === "A") {
      const work = parseHm(state.shift.hours.A.start);
      const wake = work - commute - prep - buffer;
      addBlock(spanMin(0, Math.max(0, wake), "Sleep (end)", "sleep"));
    }
  }

  for (const c of commitmentsOn(date, state.commitments)) {
    if (!c.blocked) continue;
    addBlock(span(c.start, c.end, c.title, "commitment"));
  }

  blocked = mergeSpans(blocked);

  const breakfast = mealSlot(state.shift.mealBreakfast, state.shift.mealMinutes, blocked);
  if (breakfast) addBlock(breakfast);
  blocked = mergeSpans(blocked);
  const lunch = mealSlot(state.shift.mealLunch, state.shift.mealMinutes, blocked);
  if (lunch) addBlock(lunch);
  blocked = mergeSpans(blocked);
  const dinner = mealSlot(state.shift.mealDinner, state.shift.mealMinutes, blocked);
  if (dinner) addBlock(dinner);

  const tonight = sleepTargetForTomorrow(tomorrow.code ?? tomorrow.kind, state.settings, state.shift);
  if (tonight && tonight.start > tonight.end) {
    addBlock(spanMin(tonight.start, 1440, "Sleep", "sleep"));
  } else if (tonight && tonight.start < 24 * 60 && today.code !== "C") {
    if (today.code === "B") {
      addBlock(spanMin(Math.max(parseHm(today.end ?? "22:00") + commute + 20, tonight.start), 1440, "Sleep", "sleep"));
    } else if (tonight.start >= 20 * 60) {
      addBlock(spanMin(tonight.start, 1440, "Sleep", "sleep"));
    }
  }

  blocked = mergeSpans(blocked);
  const rawWindows = invertSpans(blocked).filter((w) => w.end - w.start >= 20);
  const windows: FreeWindow[] = rawWindows.map((w) => {
    const score = scoreWindow(w, { code: today.code, energy, afterNight });
    return {
      date,
      start: formatHm(w.start),
      end: w.end >= 1440 ? "24:00" : formatHm(w.end),
      minutes: w.end - w.start,
      score,
      reason: w.end - w.start >= 60 ? "Usable study block" : "Short gap",
    };
  });

  let remainingWindows: MinuteSpan[] = rawWindows
    .map((w) => ({ ...w }))
    .sort((a, b) => scoreWindow(b, { code: today.code, energy, afterNight }) - scoreWindow(a, { code: today.code, energy, afterNight }));

  const existingKeep = state.tasks.filter(
    (t) => t.date === date && (t.pinned || t.userEdited || t.status === "completed" || t.status === "partial"),
  );
  for (const t of existingKeep) {
    remainingWindows = subtractSpan(remainingWindows, span(t.start, t.end, t.title, t.category));
  }

  const proposed: Task[] = [];
  const missed = state.tasks.filter(
    (t) =>
      t.date < date &&
      (t.status === "upcoming" || t.status === "rescheduled") &&
      t.generated &&
      !t.pinned &&
      (t.category === "study" || t.category === "typing" || t.category === "revision"),
  );
  const missedSubjects = missed.map((t) => t.subjectId).filter((s): s is SubjectId => Boolean(s));

  let budget = load;
  if (energy === "sick") {
    notes.push("Sick mode: optional workout off, study capped, sleep untouched.");
  }

  const place = (
    minutes: number,
    title: string,
    category: Task["category"],
    extra: Partial<Task>,
    why: string,
  ): Task | null => {
    if (minutes < 10) return null;
    const fit = fitInWindows(remainingWindows, minutes);
    if (!fit) {
      const shorter = Math.max(15, Math.floor(minutes * 0.6));
      const fit2 = fitInWindows(remainingWindows, shorter);
      if (!fit2) return null;
      const hm = hmSpan(fit2.start, fit2.end);
      remainingWindows = subtractSpan(remainingWindows, {
        start: fit2.start,
        end: fit2.end,
        title,
        kind: category,
      });
      notes.push(`Shortened “${title}” to ${shorter}m — ${why}`);
      return makeTask(date, title, category, hm.start, hm.end, shorter, extra, why);
    }
    const hm = hmSpan(fit.start, fit.end);
    remainingWindows = subtractSpan(remainingWindows, { start: fit.start, end: fit.end, title, kind: category });
    return makeTask(date, title, category, hm.start, hm.end, minutes, extra, why);
  };

  if (missed.length && budget > 0) {
    const first = missed[0]!;
    const mins = Math.min(25, budget, first.plannedMinutes);
    const t = place(mins, `Catch-up: ${first.title}`, first.category, {
      sourceId: `missed:${first.id}`,
      subjectId: first.subjectId,
      topicId: first.topicId,
      priority: 1,
    }, "Prioritised leftover study without duplicating the original task.");
    if (t) {
      proposed.push(t);
      budget -= t.plannedMinutes;
    }
  }

  if (!state.settings.workoutPaused && !state.settings.injured && energy !== "sick" && energy !== "exhausted") {
    const tmpl = pickWorkout(energy, false, false);
    if (tmpl && budget >= 0 && remainingWindows.some((w) => w.end - w.start >= 15)) {
      const t = place(
        Math.min(tmpl.minutes, energy === "low" ? 15 : tmpl.minutes),
        tmpl.name,
        "workout",
        { sourceId: `workout:${tmpl.id}`, priority: 2 },
        "Workout sits in a free window away from work and sleep.",
      );
      if (t) proposed.push(t);
    }
  } else if (state.settings.injured) {
    notes.push("Workouts paused (injury).");
  }

  const queue = topicQueue(state.topics, date, missedSubjects);
  const mix: Array<"learn" | "revise" | "type"> = minDay ? ["revise"] : ["learn", "revise", "type", "learn"];
  for (const kind of mix) {
    if (budget < 12) break;
    if (kind === "type") {
      const mins = Math.min(15, budget);
      const t = place(mins, "Typing practice", "typing", { sourceId: "typing:daily", priority: 2 }, "Typing uses leftover energy, not sleep.");
      if (t) {
        proposed.push(t);
        budget -= t.plannedMinutes;
      }
      continue;
    }
    const topic = kind === "revise" ? queue.find((x) => x.nextRevision && x.nextRevision <= date) ?? queue[0] : queue.find((x) => x.status !== "completed") ?? queue[0];
    if (!topic) continue;
    const mins = Math.min(kind === "learn" ? 30 : 20, budget);
    const t = place(
      mins,
      `${kind === "revise" ? "Revise" : "Study"}: ${topic.title}`,
      kind === "revise" ? "revision" : "study",
      {
        sourceId: `study:${topic.id}:${kind}`,
        subjectId: topic.subjectId,
        topicId: topic.id,
        priority: 1,
      },
      "Placed in the highest-scoring free window for this shift.",
    );
    if (t) {
      proposed.push(t);
      budget -= t.plannedMinutes;
    }
  }

  const availableStudyMinutes = windows.reduce((a, w) => a + w.minutes, 0);
  if (availableStudyMinutes < state.settings.studyGoals.minDayMinutes) {
    notes.push("Very little free time today. The engine will not steal sleep to make up study.");
  }

  return {
    date,
    blocks,
    windows,
    proposed,
    notes,
    availableStudyMinutes,
    transition: trans,
    loadMode,
  };
}

function span(start: string, end: string, title: string, kind: string): MinuteSpan {
  const s = parseHm(start);
  const e = end === "24:00" ? 1440 : parseHm(end);
  return { start: s, end: e <= s ? 1440 : e, title, kind, locked: true };
}

function spanMin(start: number, end: number, title: string, kind: string): MinuteSpan {
  const s = Math.max(0, start);
  const e = Math.min(1440, end);
  return { start: s, end: Math.max(s, e), title, kind, locked: true };
}

function makeTask(
  date: string,
  title: string,
  category: Task["category"],
  start: string,
  end: string,
  minutes: number,
  extra: Partial<Task>,
  why: string,
): Task {
  return {
    id: uid("tsk"),
    title,
    category,
    date,
    start,
    end,
    plannedMinutes: minutes,
    priority: extra.priority ?? 2,
    status: "upcoming",
    notes: extra.notes ?? "",
    repeats: false,
    generated: true,
    pinned: false,
    rescheduleHistory: [],
    userEdited: false,
    explanation: why,
    sourceId: extra.sourceId,
    subjectId: extra.subjectId,
    topicId: extra.topicId,
  };
}

export function applyGeneratedPlan(state: AppState, date: string, plan: DayPlan): Task[] {
  const keep = state.tasks.filter(
    (t) =>
      t.date !== date ||
      !t.generated ||
      t.pinned ||
      t.userEdited ||
      t.status === "completed" ||
      t.status === "partial" ||
      t.status === "skipped",
  );
  const used = new Set(keep.filter((t) => t.date === date).map((t) => t.sourceId).filter(Boolean));
  const fresh = plan.proposed.filter((p) => !p.sourceId || !used.has(p.sourceId));
  const others = state.tasks.filter((t) => t.date !== date);
  return [...others, ...keep.filter((t) => t.date === date), ...fresh];
}

export function detectConflict(
  task: Pick<Task, "date" | "start" | "end">,
  state: AppState,
): string | null {
  const plan = buildDayPlan(state, task.date);
  const start = parseHm(task.start);
  const end = task.end === "24:00" ? 1440 : parseHm(task.end);
  const hit = plan.blocks.find((b) => {
    if (!b.locked) return false;
    if (b.kind === "buffer") return false;
    const bs = parseHm(b.start);
    const be = b.end === "24:00" ? 1440 : parseHm(b.end);
    return start < be && bs < end;
  });
  if (hit) return `Overlaps ${hit.title} (${hit.start}–${hit.end})`;
  return null;
}

export function nextActionable(state: Pick<AppState, "tasks">, date: string, nowMin: number): Task | null {

  const todays = state.tasks
    .filter((t) => t.date === date && t.status === "upcoming")
    .sort((a, b) => parseHm(a.start) - parseHm(b.start));
  return todays.find((t) => parseHm(t.end) > nowMin) ?? todays[0] ?? null;
}

export function rollingHorizon(state: AppState, from: string, days = 7): { date: string; plan: DayPlan }[] {
  const out: { date: string; plan: DayPlan }[] = [];
  let cursor = from;
  for (let i = 0; i < days; i++) {
    out.push({ date: cursor, plan: buildDayPlan(state, cursor) });
    cursor = addDaysKey(cursor, 1);
  }
  return out;
}

export { energyFor, elapsedMinutes };
