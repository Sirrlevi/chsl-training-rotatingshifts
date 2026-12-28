import { isNativeApp } from "./native";
import type { AppState } from "./types";

export async function downloadBlob(filename: string, mime: string, text: string): Promise<void> {
  if (isNativeApp()) {
    // WebView cannot "download" blobs, so write a temp file and open the Android share sheet
    // (save to Drive / Files, send on WhatsApp, etc.).
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const written = await Filesystem.writeFile({
      path: filename,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: filename, files: [written.uri], dialogTitle: "Save or share" });
    return;
  }
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function backupJson(state: AppState): string {
  return JSON.stringify({ app: "ShiftLife", exportedAt: new Date().toISOString(), state }, null, 2);
}

function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function tasksCsv(state: AppState): string {
  const header = ["id", "date", "start", "end", "title", "category", "status", "plannedMinutes", "actualMinutes", "priority"];
  const rows = state.tasks.map((t) =>
    [t.id, t.date, t.start, t.end, t.title, t.category, t.status, t.plannedMinutes, t.actualMinutes ?? "", t.priority].map(csvEscape).join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function attemptsCsv(state: AppState): string {
  const header = ["id", "at", "subjectId", "topicId", "questionId", "correct", "seconds", "mode"];
  const rows = state.attempts.map((a) =>
    [a.id, a.at, a.subjectId, a.topicId, a.questionId, a.correct, a.seconds, a.mode].map(csvEscape).join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function parseBackup(text: string): AppState {
  const data = JSON.parse(text) as { state?: AppState } & AppState;
  const state = (data.state ?? data) as AppState;
  if (!state || typeof state !== "object" || !state.settings || !state.shift) {
    throw new Error("This file is not a ShiftLife backup.");
  }
  return state;
}
