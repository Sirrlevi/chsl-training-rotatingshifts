import { createFileRoute } from "@tanstack/react-router";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useClock } from "@/hooks/use-clock";
import {
  monthIncome,
  plannedVsActual,
  sleepTrend,
  studyStreak,
  subjectStats,
  typingTrend,
  weakTopics,
  workoutConsistency,
} from "@/lib/shiftlife/analytics";
import { SUBJECT_META } from "@/lib/shiftlife/content/syllabus";
import { useAppStore } from "@/lib/shiftlife/store";
import type { SubjectId } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/analytics")({ component: AnalyticsPage });

function AnalyticsPage() {
  const { dateKey } = useClock();
  const state = useAppStore();
  const stats = subjectStats(state);
  const study = plannedVsActual(state.tasks, dateKey);
  const streak = studyStreak(state, dateKey);
  const typing = typingTrend(state);
  const sleep = sleepTrend(state);
  const wo = workoutConsistency(state, dateKey);
  const weak = weakTopics(state);
  const income = monthIncome(state, dateKey);
  const missed = state.tasks.filter((t) => t.status === "skipped" || (t.status === "upcoming" && t.date < dateKey));

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Analytics</h1>
      <p className="text-sm text-muted-foreground">Only recorded activity counts. Empty charts mean you have not logged yet.</p>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Study today" value={`${study.actual}/${study.planned}m`} />
        <Stat label="Study days" value={`${streak.days}`} hint={streak.label} />
        <Stat label="Workouts 28d" value={`${wo.done}/${wo.of || 0}`} />
        <Stat label="Income this month" value={`₹${income.total.toLocaleString("en-IN")}`} />
      </div>
      {(Object.keys(stats) as SubjectId[]).map((id) => {
        const s = stats[id];
        return (
          <Card key={id}>
            <CardContent>
              <div className="flex justify-between text-sm">
                <span>{SUBJECT_META[id].title}</span>
                <span className="font-mono tabular-nums">{s.accuracy}%</span>
              </div>
              <Progress className="mt-2" value={s.topics ? (s.topicsDone / s.topics) * 100 : 0} />
              <p className="mt-1 text-xs text-muted-foreground">
                {s.attempted} questions · {s.minutes}m · {s.topicsDone}/{s.topics} modules
              </p>
            </CardContent>
          </Card>
        );
      })}
      {typing.length >= 2 ? (
        <Card>
          <CardContent className="h-40">
            <p className="mb-2 text-sm">Typing WPM</p>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={typing}>
                <CartesianGrid strokeOpacity={0.15} />
                <XAxis dataKey="at" hide />
                <YAxis width={28} />
                <Tooltip />
                <Line type="monotone" dataKey="wpm" stroke="currentColor" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Typing trend appears after two sessions.</p>
      )}
      {sleep.length >= 2 ? (
        <Card>
          <CardContent className="h-40">
            <p className="mb-2 text-sm">Sleep hours</p>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sleep}>
                <CartesianGrid strokeOpacity={0.15} />
                <XAxis dataKey="date" hide />
                <YAxis width={28} />
                <Tooltip />
                <Line type="monotone" dataKey="hours" stroke="currentColor" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      ) : null}
      {weak.length ? (
        <Card>
          <CardContent>
            <p className="mb-2 text-sm">Weak topics (recorded)</p>
            {weak.map((w) => (
              <p key={w.id} className="text-sm">
                {w.title} · {w.accuracy}%
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardContent>
          <p className="mb-2 text-sm">Missed / leftover</p>
          {missed.length === 0 ? <p className="text-sm text-muted-foreground">None recorded.</p> : null}
          {missed.slice(0, 8).map((t) => (
            <p key={t.id} className="text-sm">
              {t.date} · {t.title} · {t.status}
            </p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-display text-2xl tabular-nums">{value}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
