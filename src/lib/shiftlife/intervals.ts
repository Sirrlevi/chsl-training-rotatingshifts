import { elapsedMinutes, formatHm, parseHm } from "./time";

export interface MinuteSpan {
  start: number;
  end: number;
  title: string;
  kind: string;
  locked?: boolean;
}

export function spanFromHm(start: string, end: string, title: string, kind: string, locked = true): MinuteSpan {
  const s = parseHm(start);
  const e = end === "24:00" ? 1440 : parseHm(end);
  if (e <= s) {
    return { start: s, end: 1440, title, kind, locked };
  }
  return { start: s, end: e, title, kind, locked };
}

export function clip(span: MinuteSpan, lo = 0, hi = 1440): MinuteSpan | null {
  const start = Math.max(lo, span.start);
  const end = Math.min(hi, span.end);
  if (end <= start) return null;
  return { ...span, start, end };
}

export function mergeSpans(spans: MinuteSpan[]): MinuteSpan[] {
  const sorted = spans
    .map((s) => clip(s))
    .filter((s): s is MinuteSpan => Boolean(s))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: MinuteSpan[] = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) {
      last.end = Math.max(last.end, s.end);
      if (s.title && s.title !== last.title) last.title = `${last.title} / ${s.title}`;
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

export function invertSpans(blocked: MinuteSpan[], lo = 0, hi = 1440): MinuteSpan[] {
  const merged = mergeSpans(blocked.map((b) => clip(b, lo, hi)!).filter(Boolean));
  const gaps: MinuteSpan[] = [];
  let cursor = lo;
  for (const b of merged) {
    if (b.start > cursor) {
      gaps.push({ start: cursor, end: b.start, title: "free", kind: "free" });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < hi) gaps.push({ start: cursor, end: hi, title: "free", kind: "free" });
  return gaps;
}

export function overlaps(a: MinuteSpan, b: MinuteSpan): boolean {
  return a.start < b.end && b.start < a.end;
}

export function contains(outer: MinuteSpan, inner: MinuteSpan): boolean {
  return inner.start >= outer.start && inner.end <= outer.end;
}

export function subtractSpan(windows: MinuteSpan[], block: MinuteSpan): MinuteSpan[] {
  const out: MinuteSpan[] = [];
  for (const w of windows) {
    if (!overlaps(w, block)) {
      out.push(w);
      continue;
    }
    if (block.start > w.start) out.push({ ...w, end: Math.min(w.end, block.start) });
    if (block.end < w.end) out.push({ ...w, start: Math.max(w.start, block.end) });
  }
  return out.filter((w) => w.end - w.start >= 5);
}

export function fitInWindows(
  windows: MinuteSpan[],
  duration: number,
  preferStart?: number,
): { start: number; end: number; window: MinuteSpan } | null {
  const ranked = windows
    .filter((w) => w.end - w.start >= duration)
    .slice()
    .sort((a, b) => {
      if (preferStart != null) {
        const da = Math.abs(a.start - preferStart);
        const db = Math.abs(b.start - preferStart);
        if (da !== db) return da - db;
      }
      return b.end - b.start - (a.end - a.start);
    });
  const w = ranked[0];
  if (!w) return null;
  let start = w.start;
  if (preferStart != null) start = Math.min(Math.max(preferStart, w.start), w.end - duration);
  return { start, end: start + duration, window: w };
}

export function hmSpan(start: number, end: number): { start: string; end: string } {
  return { start: formatHm(start), end: end >= 1440 ? "24:00" : formatHm(end) };
}

export function spanMinutes(start: string, end: string): number {
  return elapsedMinutes(start, end === "24:00" ? "00:00" : end) || (end === "24:00" ? 1440 - parseHm(start) : elapsedMinutes(start, end));
}
