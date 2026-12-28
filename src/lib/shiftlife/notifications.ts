import { addDaysKey, dateKeyInZone, endOfMonthKey, formatDuration, minutesOfDay, monthLabel, parseDateKey, parseHm, startOfMonthKey } from "./time";
import { resolveShift } from "./shifts";
import { isNativeApp } from "./native";
import { UPDATE_NOTIFICATION_ID } from "./updater";
import { computeMonthlySalaryFromRecords } from "./attendance-selectors";
import type { AppState, Task } from "./types";

export async function ensureNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (isNativeApp()) {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const current = await LocalNotifications.checkPermissions();
      const res = current.display === "granted" ? current : await LocalNotifications.requestPermissions();
      return res.display === "granted" ? "granted" : res.display === "denied" ? "denied" : "default";
    } catch {
      return "unsupported";
    }
  }
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission;
  }
  return Notification.requestPermission();
}

function inQuietHours(mins: number, start: string, end: string): boolean {
  const a = parseHm(start);
  const b = parseHm(end);
  if (a === b) return false;
  if (a < b) return mins >= a && mins < b;
  return mins >= a || mins < b;
}

function fire(title: string, body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, silent: false });
  } catch {
    /* browsers can block without throwing a typed error */
  }
}

export function tickReminders(
  state: AppState,
  now: Date,
  dateKey: string,
  nowMin: number,
  mark: (key: string, at: string) => void,
): void {
  // Inside the Android app, reminders are scheduled ahead of time (see syncNativeReminders).
  if (isNativeApp()) return;
  const prefs = state.settings.reminders;
  if (!prefs.enabled) return;
  if (inQuietHours(nowMin, prefs.quietStart, prefs.quietEnd)) return;
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const stamp = `${dateKey}-${nowMin}`;
  const due = (key: string) => state.lastNotified[key] !== dateKey;

  const shift = resolveShift(dateKey, state.shift, state.overrides, state.sundayJob);
  if (prefs.shiftStart && shift.start && due(`shift:${dateKey}`)) {
    const lead = parseHm(shift.start) - prefs.shiftLeadMinutes;
    if (nowMin >= lead && nowMin < parseHm(shift.start) + 5) {
      fire("Shift coming up", `${shift.label}. Lead time is approximate in the browser.`);
      mark(`shift:${dateKey}`, stamp);
    }
  }

  if (prefs.sleepWindDown) {
    const key = `wind:${dateKey}`;
    const sleepTask = state.tasks.find((t) => t.date === dateKey && t.category === "sleep");
    const start = sleepTask ? parseHm(sleepTask.start) : parseHm(state.settings.defaultSleepStart);
    const lead = start - prefs.windDownLeadMinutes;
    if (due(key) && nowMin >= lead && nowMin < start) {
      fire("Wind down", "Sleep is protected. ShiftLife will not stack study into this window.");
      mark(key, stamp);
    }
  }

  const pingTask = (t: Task, kind: "study" | "typing" | "workout" | "revision") => {
    if (!prefs[kind]) return;
    const key = `task:${t.id}`;
    if (!due(key)) return;
    if (Math.abs(parseHm(t.start) - nowMin) > 1) return;
    if (t.status !== "upcoming") return;
    fire(t.title, `${t.start}–${t.end}. Delivery is best-effort while the app is open.`);
    mark(key, stamp);
  };

  for (const t of state.tasks.filter((x) => x.date === dateKey)) {
    if (t.category === "study" || t.category === "revision") pingTask(t, t.category === "revision" ? "revision" : "study");
    if (t.category === "typing") pingTask(t, "typing");
    if (t.category === "workout") pingTask(t, "workout");
  }

  if (prefs.deadlines && state.exam.examDate && due(`exam:${state.exam.examDate}`)) {
    const days = state.exam.examDate;
    if (days === dateKey) {
      fire("Exam date (as you entered)", "This is your tracker date, not an SSC confirmation.");
      mark(`exam:${state.exam.examDate}`, stamp);
    }
  }

  // Attendance + salary reminders.
  const todayRecord = state.attendanceRecords.find((r) => r.date === dateKey);
  const activeRule = todayRecord ? state.shiftRules.find((r) => r.id === todayRecord.shiftRuleId) : undefined;

  if (prefs.missingPunch && activeRule && todayRecord?.punchIn && !todayRecord.punchOut) {
    const key = `missingpunch:${dateKey}`;
    const windowEndPlusBuffer = parseHm(activeRule.punchOutWindowEnd) + 60;
    if (due(key) && nowMin >= windowEndPlusBuffer) {
      fire("Missing punch-out", `Punched in at ${todayRecord.punchIn} but no punch-out recorded yet.`);
      mark(key, stamp);
    }
  }

  if (prefs.overtimeAlert && todayRecord?.punchOut && todayRecord.computed.overtimeMinutes > 0) {
    const key = `ot:${dateKey}`;
    if (due(key)) {
      fire("Overtime detected", `${formatDuration(todayRecord.computed.overtimeMinutes)} overtime recorded today.`);
      mark(key, stamp);
    }
  }

  if (prefs.salarySummary && addDaysKey(dateKey, 1).slice(0, 7) !== dateKey.slice(0, 7) && nowMin >= 20 * 60) {
    const monthKey = dateKey.slice(0, 7);
    const key = `salary:${monthKey}`;
    if (due(key)) {
      const daysInMonth = Number(endOfMonthKey(dateKey).slice(8, 10));
      const result = computeMonthlySalaryFromRecords(monthKey, state.attendanceRecords, daysInMonth, state.salaryConfig);
      fire(
        `${monthLabel(startOfMonthKey(dateKey))} Salary Summary`,
        `Estimated net ₹${result.netSalary.toFixed(0)} · ${result.presentDays + result.halfDays} days worked · OT ${formatDuration(result.overtimeMinutesTotal)}.`,
      );
      mark(key, stamp);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Android app: schedule reminders on the phone itself                  */
/* ------------------------------------------------------------------ */

/** Offset (ms) between UTC and the given IANA zone at the given instant. */
function tzOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The real instant for a wall-clock date + "HH:MM" in the given time zone. */
export function zonedInstant(dateKey: string, hm: string, timeZone: string): Date {
  const { y, m, d } = parseDateKey(dateKey);
  const mins = parseHm(hm);
  const wall = Date.UTC(y, m - 1, d, Math.floor(mins / 60), mins % 60);
  let guess = wall - tzOffsetMs(new Date(wall), timeZone);
  guess = wall - tzOffsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

export interface PlannedReminder {
  key: string;
  at: Date;
  title: string;
  body: string;
}

/** Reminders the app would show over the next `days` days, mirroring tickReminders. */
export function planReminders(state: AppState, now: Date, days = 7): PlannedReminder[] {
  const prefs = state.settings.reminders;
  if (!prefs.enabled) return [];
  const tz = state.shift.timezone;
  const out: PlannedReminder[] = [];
  const today = dateKeyInZone(now, tz);

  const push = (key: string, at: Date, title: string, body: string) => {
    if (at.getTime() <= now.getTime() + 5000) return;
    if (inQuietHours(minutesOfDay(at, tz), prefs.quietStart, prefs.quietEnd)) return;
    out.push({ key, at, title, body });
  };

  for (let i = 0; i < days; i++) {
    const dateKey = addDaysKey(today, i);

    const shift = resolveShift(dateKey, state.shift, state.overrides, state.sundayJob);
    if (prefs.shiftStart && shift.start) {
      const at = new Date(zonedInstant(dateKey, shift.start, tz).getTime() - prefs.shiftLeadMinutes * 60_000);
      push(`shift:${dateKey}`, at, "Shift coming up", shift.label);
    }

    if (prefs.sleepWindDown) {
      const sleepTask = state.tasks.find((t) => t.date === dateKey && t.category === "sleep");
      const start = sleepTask ? sleepTask.start : state.settings.defaultSleepStart;
      const at = new Date(zonedInstant(dateKey, start, tz).getTime() - prefs.windDownLeadMinutes * 60_000);
      push(`wind:${dateKey}`, at, "Wind down", "Sleep is protected. ShiftLife will not stack study into this window.");
    }

    for (const t of state.tasks) {
      if (t.date !== dateKey || t.status !== "upcoming") continue;
      const kind =
        t.category === "study" ? "study"
        : t.category === "revision" ? "revision"
        : t.category === "typing" ? "typing"
        : t.category === "workout" ? "workout"
        : null;
      if (!kind || !prefs[kind]) continue;
      push(`task:${t.id}`, zonedInstant(dateKey, t.start, tz), t.title, `${t.start}–${t.end}`);
    }

    if (prefs.deadlines && state.exam.examDate === dateKey) {
      push(`exam:${dateKey}`, zonedInstant(dateKey, "08:00", tz), "Exam date (as you entered)", "This is your tracker date, not an SSC confirmation.");
    }

    if (prefs.salarySummary && addDaysKey(dateKey, 1).slice(0, 7) !== dateKey.slice(0, 7)) {
      const monthKey = dateKey.slice(0, 7);
      const daysInMonth = Number(endOfMonthKey(dateKey).slice(8, 10));
      const result = computeMonthlySalaryFromRecords(monthKey, state.attendanceRecords, daysInMonth, state.salaryConfig);
      push(
        `salary:${monthKey}`,
        zonedInstant(dateKey, "20:00", tz),
        `${monthLabel(startOfMonthKey(dateKey))} Salary Summary`,
        `Estimated net ₹${result.netSalary.toFixed(0)} · ${result.presentDays + result.halfDays} days worked · OT ${formatDuration(result.overtimeMinutesTotal)}.`,
      );
    }
  }
  return out;
}

function notificationId(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return (Math.abs(h) % 2_000_000_000) + 1;
}

/**
 * Replace all pending phone notifications with the current plan. Safe to call often;
 * does nothing outside the Android app or when permission was not granted.
 */
export async function syncNativeReminders(state: AppState): Promise<void> {
  if (!isNativeApp()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const perm = await LocalNotifications.checkPermissions();
  const pending = await LocalNotifications.getPending();
  // Never cancel the app-update notification — it is not a reminder.
  const reminderIds = pending.notifications.filter((n) => n.id !== UPDATE_NOTIFICATION_ID).map((n) => ({ id: n.id }));
  if (reminderIds.length > 0) {
    await LocalNotifications.cancel({ notifications: reminderIds });
  }
  if (perm.display !== "granted") return;
  const planned = planReminders(state, new Date(), 7);
  if (planned.length === 0) return;
  await LocalNotifications.schedule({
    notifications: planned.map((r) => ({
      id: notificationId(r.key),
      title: r.title,
      body: r.body,
      schedule: { at: r.at, allowWhileIdle: true },
    })),
  });
}
