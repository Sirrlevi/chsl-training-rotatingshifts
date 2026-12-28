import { addDaysKey, elapsedMinutes } from "./time";
import type { AppState, SubjectId, Task } from "./types";

export function accuracy(correct: number, attempted: number): number {
  if (attempted <= 0) return 0;
  return Math.round((correct / attempted) * 1000) / 10;
}

export function subjectStats(state: Pick<AppState, "topics" | "attempts">): Record<
  SubjectId,
  { attempted: number; correct: number; minutes: number; accuracy: number; topicsDone: number; topics: number }
> {
  const subjects: SubjectId[] = ["maths", "reasoning", "english", "gk", "computer", "typing"];
  const out = {} as ReturnType<typeof subjectStats>;
  for (const s of subjects) {
    const topics = state.topics.filter((t) => t.subjectId === s);
    const attempts = state.attempts.filter((a) => a.subjectId === s);
    const correct = attempts.filter((a) => a.correct).length;
    out[s] = {
      attempted: attempts.length,
      correct,
      minutes: topics.reduce((n, t) => n + t.minutesSpent, 0),
      accuracy: accuracy(correct, attempts.length),
      topicsDone: topics.filter((t) => t.status === "completed").length,
      topics: topics.length,
    };
  }
  return out;
}

export function plannedVsActual(tasks: Task[], date: string): { planned: number; actual: number; completed: number } {
  const todays = tasks.filter((t) => t.date === date && (t.category === "study" || t.category === "revision" || t.category === "typing"));
  return {
    planned: todays.reduce((n, t) => n + t.plannedMinutes, 0),
    actual: todays.reduce((n, t) => n + (t.actualMinutes ?? (t.status === "completed" ? t.plannedMinutes : 0)), 0),
    completed: todays.filter((t) => t.status === "completed").length,
  };
}

export function studyStreak(state: AppState, today: string): { days: number; label: string } {
  let days = 0;
  let cursor = today;
  for (let i = 0; i < 120; i++) {
    const has = state.attempts.some((a) => a.at.slice(0, 10) === cursor) ||
      state.tasks.some((t) => t.date === cursor && t.status === "completed" && (t.category === "study" || t.category === "revision"));
    const sick = state.settings.energyDate === cursor && (state.settings.energyToday === "sick" || state.settings.energyToday === "exhausted");
    const rest = !has && sick;
    if (has) days += 1;
    else if (rest) {
      /* illness does not break or increment */
    } else if (i === 0) {
      cursor = addDaysKey(cursor, -1);
      continue;
    } else break;
    cursor = addDaysKey(cursor, -1);
  }
  return { days, label: "Study days (illness does not break this)" };
}

export function typingTrend(state: AppState): { at: string; wpm: number; accuracy: number }[] {
  return [...state.typingSessions]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-12)
    .map((s) => ({ at: s.at.slice(0, 10), wpm: s.wpm, accuracy: s.accuracy }));
}

export function sleepTrend(state: AppState): { date: string; hours: number; energy: number }[] {
  return [...state.sleepLogs]
    .filter((s) => !s.nap)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14)
    .map((s) => ({ date: s.date, hours: Math.round((s.minutes / 60) * 10) / 10, energy: s.energy }));
}

export function workoutConsistency(state: AppState, today: string): { done: number; of: number } {
  let done = 0;
  let of = 0;
  let cursor = addDaysKey(today, -27);
  for (let i = 0; i < 28; i++) {
    const logs = state.workoutLogs.filter((w) => w.date === cursor);
    if (logs.length) {
      of += 1;
      if (logs.some((l) => l.completed)) done += 1;
    }
    cursor = addDaysKey(cursor, 1);
  }
  return { done, of };
}

export function monthIncome(state: AppState, monthKey: string): { total: number; byKind: Record<string, number> } {
  const prefix = monthKey.slice(0, 7);
  const rows = state.income.filter((i) => i.date.startsWith(prefix));
  const byKind: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    byKind[r.kind] = (byKind[r.kind] ?? 0) + r.amount;
    total += r.amount;
  }
  return { total, byKind };
}

export function weakTopics(state: AppState, n = 5): { id: string; title: string; accuracy: number }[] {
  return state.topics
    .filter((t) => t.questionsAttempted >= 3)
    .map((t) => ({
      id: t.id,
      title: t.title,
      accuracy: accuracy(t.questionsCorrect, t.questionsAttempted),
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, n);
}

export { elapsedMinutes };
