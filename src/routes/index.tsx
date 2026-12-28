import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { CalendarDays, Clock3, WalletCards } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ShiftMark } from "@/components/shift-mark";
import { useClock } from "@/hooks/use-clock";
import { plannedVsActual, subjectStats } from "@/lib/shiftlife/analytics";
import { nextActionable } from "@/lib/shiftlife/scheduler";
import { resolveShift } from "@/lib/shiftlife/shifts";
import { useAppStore } from "@/lib/shiftlife/store";
import { addDaysKey, formatDateLong, parseHm } from "@/lib/shiftlife/time";
import type { EnergyMode } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/")({ component: Home });

const ENERGIES: EnergyMode[] = ["sick", "exhausted", "low", "normal", "high"];

function Home() {
  const { dateKey, clock, minutes } = useClock();
  const shiftCfg = useAppStore((s) => s.shift);
  const overrides = useAppStore((s) => s.overrides);
  const sunday = useAppStore((s) => s.sundayJob);
  const tasks = useAppStore((s) => s.tasks);
  const settings = useAppStore((s) => s.settings);
  const topics = useAppStore((s) => s.topics);
  const attempts = useAppStore((s) => s.attempts);
  const setEnergy = useAppStore((s) => s.setEnergy);
  const setTaskStatus = useAppStore((s) => s.setTaskStatus);
  const generateRange = useAppStore((s) => s.generateRange);

  const today = useMemo(
    () => resolveShift(dateKey, shiftCfg, overrides, sunday),
    [dateKey, shiftCfg, overrides, sunday],
  );
  const tomorrow = useMemo(
    () => resolveShift(addDaysKey(dateKey, 1), shiftCfg, overrides, sunday),
    [dateKey, shiftCfg, overrides, sunday],
  );
  const next = nextActionable({ tasks }, dateKey, minutes);
  const study = plannedVsActual(tasks, dateKey);
  const stats = subjectStats({ topics, attempts });
  const mathsPct = stats.maths.topics ? Math.round((stats.maths.topicsDone / stats.maths.topics) * 100) : 0;
  const shiftStartMin = today.start ? parseHm(today.start) : null;
  const untilShift =
    today.code && shiftStartMin != null && minutes < shiftStartMin
      ? shiftStartMin - minutes
      : tomorrow.start && tomorrow.code
        ? parseHm(tomorrow.start) + 1440 - minutes
        : null;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">Today</p>
          <h1 className="font-display text-3xl leading-none">{formatDateLong(dateKey)}</h1>
          <p className="mt-1 font-mono text-sm tabular-nums text-muted-foreground">{clock}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => generateRange(dateKey, 7)}>
          Rebuild plan
        </Button>
      </div>

      <Card>
        <CardContent className="space-y-3">
          <ShiftMark shift={today} large />
          {untilShift != null && untilShift > 0 && untilShift < 12 * 60 ? (
            <p className="text-sm text-muted-foreground">
              Next factory block in {Math.floor(untilShift / 60)}h {untilShift % 60}m
            </p>
          ) : null}
          <div className="rounded-lg bg-muted p-3">
            <p className="text-xs text-muted-foreground uppercase">Tomorrow</p>
            <ShiftMark shift={tomorrow} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3">
          <div>
            <p className="text-xs tracking-widest text-muted-foreground uppercase">Work</p>
            <h2 className="mt-1 font-display text-xl">Attendance & salary</h2>
            <p className="mt-1 text-sm text-muted-foreground">Punch, review your calendar, or check the live monthly projection.</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Link to="/attendance" className="rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Clock3 className="size-4" />
              <span className="mt-2 block text-xs font-medium">Attendance</span>
            </Link>
            <Link to="/calendar" className="rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <CalendarDays className="size-4" />
              <span className="mt-2 block text-xs font-medium">Calendar</span>
            </Link>
            <Link to="/salary" className="rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <WalletCards className="size-4" />
              <span className="mt-2 block text-xs font-medium">Salary</span>
            </Link>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3">
          <p className="text-xs tracking-widest text-muted-foreground uppercase">Energy today</p>
          <div className="flex flex-wrap gap-1.5">
            {ENERGIES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  setEnergy(dateKey, e);
                  generateRange(dateKey, 2);
                }}
                className={`min-h-10 rounded-full px-3 text-xs capitalize ${
                  settings.energyDate === dateKey && settings.energyToday === e
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                }`}
              >
                {e}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Sick and exhausted days shrink optional work. Sleep is never used to catch up.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <p className="text-xs tracking-widest text-muted-foreground uppercase">Next task</p>
          {next ? (
            <>
              <h2 className="font-display text-2xl leading-tight">{next.title}</h2>
              <p className="font-mono text-sm tabular-nums">
                {next.start}–{next.end} · {next.plannedMinutes}m
              </p>
              {next.explanation ? <p className="text-sm text-muted-foreground">{next.explanation}</p> : null}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" onClick={() => setTaskStatus(next.id, "completed", { actualMinutes: next.plannedMinutes })}>
                  Mark done
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTaskStatus(next.id, "skipped", { skipReason: "manual" })}>
                  Skip
                </Button>
                {next.topicId ? (
                  <Button size="sm" variant="secondary" asChild>
                    <Link to="/practice/$topicId" params={{ topicId: next.topicId }}>
                      Open
                    </Link>
                  </Button>
                ) : next.category === "typing" ? (
                  <Button size="sm" variant="secondary" asChild>
                    <Link to="/typing">Type</Link>
                  </Button>
                ) : null}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No upcoming task in this window. Rest is allowed.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent>
            <p className="text-xs text-muted-foreground">Study today</p>
            <p className="font-display text-2xl tabular-nums">
              {study.actual}
              <span className="text-base text-muted-foreground">/{study.planned}m</span>
            </p>
            <Progress className="mt-2" value={study.planned ? (study.actual / study.planned) * 100 : 0} />
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-muted-foreground">Maths modules</p>
            <p className="font-display text-2xl tabular-nums">{mathsPct}%</p>
            <Progress className="mt-2" value={mathsPct} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline">
          <Link to="/study">Start study</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/typing">Typing</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/fitness">Workout</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/sleep">Log sleep</Link>
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        Weekly rotation {shiftCfg.sequence.join(" → ")} (changes every Monday) from {shiftCfg.cycleStart}. Manual overrides never rewrite the cycle unless you choose Reset future.
      </p>
      <div className="flex flex-wrap gap-2">
        <Badge tone="a">A 06–14</Badge>
        <Badge tone="c">C 22–06</Badge>
        <Badge tone="b">B 14–22</Badge>
      </div>
    </div>
  );
}
