import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { computeTypingStats, TYPING_PASSAGES } from "@/lib/shiftlife/content/typing";
import { typingTrend } from "@/lib/shiftlife/analytics";
import { useAppStore } from "@/lib/shiftlife/store";

export const Route = createFileRoute("/typing")({ component: TypingPage });

function TypingPage() {
  const log = useAppStore((s) => s.logTyping);
  const targets = useAppStore((s) => s.settings.typing);
  const patch = useAppStore((s) => s.patchSettings);
  const sessions = useAppStore((s) => s.typingSessions);
  const trend = typingTrend(useAppStore.getState());
  const [lang, setLang] = useState<"en" | "hi">(targets.language);
  const [passageId, setPassageId] = useState(TYPING_PASSAGES[2]!.id);
  const [mins, setMins] = useState(5);
  const [custom, setCustom] = useState(0);
  const duration = custom || mins;
  const passage = TYPING_PASSAGES.find((p) => p.id === passageId) ?? TYPING_PASSAGES[0]!;
  const [typed, setTyped] = useState("");
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(duration * 60);
  const [backspaces, setBackspaces] = useState(0);
  const started = useRef<number | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (!running || paused) return;
    const id = window.setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          window.clearInterval(id);
          finish(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused]);

  const elapsedMs = useMemo(() => (duration * 60 - left) * 1000, [duration, left]);
  const stats = computeTypingStats({ elapsedMs: Math.max(elapsedMs, 1000), target: passage.text, typed, backspaces });

  function start() {
    setTyped("");
    setBackspaces(0);
    setLeft(duration * 60);
    setPaused(false);
    setRunning(true);
    started.current = Date.now();
    elapsedRef.current = 0;
  }
  function finish(fromTimer = false) {
    setRunning(false);
    const elapsed = fromTimer ? duration * 60 * 1000 : Math.max(1000, (duration * 60 - left) * 1000);
    const s = computeTypingStats({ elapsedMs: elapsed, target: passage.text, typed, backspaces });
    log({
      at: new Date().toISOString(),
      language: lang,
      minutes: Math.round((elapsed / 60000) * 10) / 10,
      targetChars: passage.text.length,
      typedChars: s.typedChars,
      correctChars: s.correctChars,
      errors: s.errors,
      backspaces,
      wpm: s.wpm,
      accuracy: s.accuracy,
      passageId: passage.id,
      timed: true,
    });
  }

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Typing</h1>
      <p className="text-sm text-muted-foreground">
        Practice only. Default targets {targets.englishWpm} WPM English / {targets.hindiWpm} Hindi at {targets.accuracy}% — change them to match the notice you apply under. This is not an official skill-test result.
      </p>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant={lang === "en" ? "default" : "outline"} onClick={() => setLang("en")}>
          English
        </Button>
        <Button size="sm" variant={lang === "hi" ? "default" : "outline"} onClick={() => setLang("hi")}>
          Hindi
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {TYPING_PASSAGES.filter((p) => p.language === lang).map((p) => (
          <Button key={p.id} size="sm" variant={passageId === p.id ? "default" : "outline"} onClick={() => setPassageId(p.id)}>
            {p.title}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {[5, 10, 15, 20].map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mins === m && !custom ? "default" : "outline"}
            onClick={() => {
              setMins(m);
              setCustom(0);
            }}
          >
            {m}m
          </Button>
        ))}
        <Input
          className="w-24"
          type="number"
          placeholder="Custom"
          onChange={(e) => setCustom(Number(e.target.value) || 0)}
        />
      </div>
      <Card>
        <CardContent className="space-y-3">
          <p className="text-sm leading-relaxed text-muted-foreground">{passage.text}</p>
          <textarea
            className="min-h-32 w-full rounded-md bg-background p-3 font-mono text-sm shadow-[var(--shadow-border)]"
            value={typed}
            disabled={!running || paused}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace") setBackspaces((n) => n + 1);
            }}
            placeholder={running ? "Type here" : "Press start, then type"}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <div className="flex flex-wrap gap-3 font-mono text-sm tabular-nums">
            <span>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
            <span>{stats.wpm} WPM</span>
            <span>{stats.accuracy}%</span>
            <span>{backspaces} bksp</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {!running ? (
              <Button onClick={start}>Start</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setPaused((p) => !p)}>
                  {paused ? "Resume" : "Pause"}
                </Button>
                <Button onClick={() => finish(false)}>Finish</Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2">
          <p className="font-medium">History</p>
          {sessions.length === 0 ? <p className="text-sm text-muted-foreground">No sessions yet.</p> : null}
          {sessions
            .slice()
            .reverse()
            .slice(0, 8)
            .map((s) => (
              <p key={s.id} className="font-mono text-xs tabular-nums text-muted-foreground">
                {s.at.slice(0, 16)} · {s.language} · {s.wpm} wpm · {s.accuracy}%
              </p>
            ))}
          {trend.length ? (
            <p className="text-xs text-muted-foreground">
              Latest trend: {trend.map((t) => `${t.wpm}`).join(" → ")} WPM
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              defaultValue={targets.englishWpm}
              onBlur={(e) => patch({ typing: { ...targets, englishWpm: Number(e.target.value) || targets.englishWpm } })}
            />
            <Input
              type="number"
              defaultValue={targets.hindiWpm}
              onBlur={(e) => patch({ typing: { ...targets, hindiWpm: Number(e.target.value) || targets.hindiWpm } })}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
