import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { pickWorkout, WORKOUT_DISCLAIMER, WORKOUTS } from "@/lib/shiftlife/content/workouts";
import { useClock } from "@/hooks/use-clock";
import { useAppStore } from "@/lib/shiftlife/store";

export const Route = createFileRoute("/fitness")({ component: FitnessPage });

function FitnessPage() {
  const { dateKey } = useClock();
  const settings = useAppStore((s) => s.settings);
  const patch = useAppStore((s) => s.patchSettings);
  const logs = useAppStore((s) => s.workoutLogs);
  const log = useAppStore((s) => s.logWorkout);
  const addWeight = useAppStore((s) => s.addWeight);
  const energy = settings.energyDate === dateKey ? settings.energyToday : "normal";
  const suggested = pickWorkout(energy, settings.workoutPaused, settings.injured);
  const [activeId, setActiveId] = useState(suggested?.id ?? WORKOUTS[0]!.id);
  const tmpl = WORKOUTS.find((w) => w.id === activeId) ?? WORKOUTS[0]!;
  const [kg, setKg] = useState("");

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Fitness</h1>
      <p className="text-sm text-muted-foreground">{WORKOUT_DISCLAIMER}</p>
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm">Pause workouts</span>
            <Switch checked={settings.workoutPaused} onCheckedChange={(v) => patch({ workoutPaused: v })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Injured / reduced</span>
            <Switch checked={settings.injured} onCheckedChange={(v) => patch({ injured: v })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Private weight log</span>
            <Switch checked={settings.trackWeight} onCheckedChange={(v) => patch({ trackWeight: v })} />
          </div>
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-1">
        {WORKOUTS.map((w) => (
          <Button key={w.id} size="sm" variant={activeId === w.id ? "default" : "outline"} onClick={() => setActiveId(w.id)}>
            {w.name}
          </Button>
        ))}
      </div>
      {settings.workoutPaused || energy === "sick" ? (
        <p className="text-sm">Rest day. Optional walk only if you feel up to it.</p>
      ) : null}
      <Card>
        <CardContent className="space-y-3">
          <h2 className="font-display text-xl">{tmpl.name}</h2>
          <p className="text-sm text-muted-foreground">
            {tmpl.focus} · {tmpl.minutes}m
          </p>
          <ol className="space-y-2 text-sm">
            {tmpl.exercises.map((e) => (
              <li key={e.id} className="rounded-md bg-muted p-3">
                <p className="font-medium">{e.name}</p>
                <p className="text-muted-foreground">
                  {e.sets} × {e.reps} · rest {e.restSec}s · {e.equipment}
                </p>
              </li>
            ))}
          </ol>
          <Button
            className="w-full"
            onClick={() => {
              log({
                date: dateKey,
                templateId: tmpl.id,
                title: tmpl.name,
                completed: true,
                reduced: energy === "low" || settings.injured,
                durationMin: tmpl.minutes,
                setsCompleted: tmpl.exercises.reduce((n, e) => n + e.sets, 0),
                notes: "",
                entries: tmpl.exercises.map((e) => ({ exerciseId: e.id, sets: e.sets, reps: e.reps })),
              });
              toast("Workout logged");
            }}
          >
            Log as completed
          </Button>
        </CardContent>
      </Card>
      {settings.trackWeight ? (
        <Card>
          <CardContent className="flex gap-2">
            <Input value={kg} onChange={(e) => setKg(e.target.value)} placeholder="kg" type="number" />
            <Button
              onClick={() => {
                const n = Number(kg);
                if (!n) return;
                addWeight(dateKey, n);
                setKg("");
                toast("Saved privately on this device");
              }}
            >
              Save
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <div className="space-y-1">
        <p className="text-xs uppercase text-muted-foreground">Recent</p>
        {logs.length === 0 ? <p className="text-sm text-muted-foreground">No workouts logged.</p> : null}
        {logs
          .slice()
          .reverse()
          .slice(0, 8)
          .map((l) => (
            <p key={l.id} className="text-sm">
              {l.date} · {l.title} · {l.durationMin}m {l.reduced ? "(reduced)" : ""}
            </p>
          ))}
      </div>
    </div>
  );
}
