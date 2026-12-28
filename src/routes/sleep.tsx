import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClock } from "@/hooks/use-clock";
import { sleepTrend } from "@/lib/shiftlife/analytics";
import { useAppStore } from "@/lib/shiftlife/store";
import { elapsedMinutes, formatDuration } from "@/lib/shiftlife/time";

export const Route = createFileRoute("/sleep")({ component: SleepPage });

function SleepPage() {
  const { dateKey } = useClock();
  const logSleep = useAppStore((s) => s.logSleep);
  const logs = useAppStore((s) => s.sleepLogs);
  const settings = useAppStore((s) => s.settings);
  const patch = useAppStore((s) => s.patchSettings);
  const generateRange = useAppStore((s) => s.generateRange);
  const [start, setStart] = useState("22:30");
  const [end, setEnd] = useState("06:00");
  const [energy, setEnergy] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [fatigue, setFatigue] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [nap, setNap] = useState(false);
  const trend = sleepTrend(useAppStore.getState());
  const mins = elapsedMinutes(start, end);

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Sleep</h1>
      <p className="text-sm text-muted-foreground">
        Crossing midnight is counted correctly. The planner will not take sleep to repay missed study.
      </p>
      <Card>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Fell asleep</Label>
              <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div>
              <Label>Woke</Label>
              <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <p className="font-mono text-sm tabular-nums">{formatDuration(mins)}</p>
          <Label>Energy 1–5</Label>
          <Row n={energy} set={setEnergy} />
          <Label>Fatigue 1–5</Label>
          <Row n={fatigue} set={setFatigue} />
          <Button variant={nap ? "default" : "outline"} size="sm" onClick={() => setNap((v) => !v)}>
            {nap ? "Nap" : "Main sleep"}
          </Button>
          <Button
            className="w-full"
            onClick={() => {
              logSleep({ date: dateKey, start, end, nap, energy, fatigue, notes: "" });
              generateRange(dateKey, 2);
              toast("Sleep saved");
            }}
          >
            Save
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2">
          <Label>Sleep target (hours)</Label>
          <Input
            type="number"
            step="0.5"
            defaultValue={settings.sleepTargetHours}
            onBlur={(e) => patch({ sleepTargetHours: Number(e.target.value) || settings.sleepTargetHours })}
          />
          <Label>Minimum sleep (hours)</Label>
          <Input
            type="number"
            step="0.5"
            defaultValue={settings.minSleepHours}
            onBlur={(e) => patch({ minSleepHours: Number(e.target.value) || settings.minSleepHours })}
          />
        </CardContent>
      </Card>
      <div>
        <p className="text-xs uppercase text-muted-foreground">Recent</p>
        {trend.map((t) => (
          <p key={t.date} className="font-mono text-sm tabular-nums">
            {t.date} · {t.hours}h · energy {t.energy}
          </p>
        ))}
        {logs.filter((l) => l.nap).length ? (
          <p className="text-xs text-muted-foreground">{logs.filter((l) => l.nap).length} naps logged</p>
        ) : null}
      </div>
    </div>
  );
}

function Row({ n, set }: { n: 1 | 2 | 3 | 4 | 5; set: (v: 1 | 2 | 3 | 4 | 5) => void }) {
  return (
    <div className="flex gap-1">
      {([1, 2, 3, 4, 5] as const).map((i) => (
        <button
          key={i}
          type="button"
          className={`size-11 rounded-md ${n === i ? "bg-primary text-primary-foreground" : "bg-muted"}`}
          onClick={() => set(i)}
        >
          {i}
        </button>
      ))}
    </div>
  );
}
