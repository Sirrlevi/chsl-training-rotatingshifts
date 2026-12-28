import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useClock } from "@/hooks/use-clock";
import { buildDayPlan, detectConflict } from "@/lib/shiftlife/scheduler";
import { resolveShift } from "@/lib/shiftlife/shifts";
import { useAppStore } from "@/lib/shiftlife/store";
import { addDaysKey, formatDateShort, parseHm, startOfWeekKey, weekdayKey, weekdayName } from "@/lib/shiftlife/time";
import { uid } from "@/lib/utils";
import type { Task, TaskCategory } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/planner")({ component: PlannerPage });

function PlannerPage() {
  const { dateKey } = useClock();
  const [view, setView] = useState(dateKey);
  const state = useAppStore();
  const plan = useMemo(() => buildDayPlan(state, view), [state.tasks, state.shift, state.settings.energyToday, state.settings.energyDate, state.overrides, state.sundayJob, state.commitments, view]);
  const shift = resolveShift(view, state.shift, state.overrides, state.sundayJob);
  const weekStart = startOfWeekKey(view);
  const week = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStart, i));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl">Planner</h1>
        <Button variant="outline" size="sm" asChild>
          <Link to="/calendar">Month</Link>
        </Button>
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {week.map((d) => {
          const s = resolveShift(d, state.shift, state.overrides, state.sundayJob);
          return (
            <button
              key={d}
              type="button"
              onClick={() => setView(d)}
              className={`min-w-12 rounded-lg px-2 py-2 text-center ${d === view ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            >
              <div className="text-[10px] uppercase">{weekdayName(d)}</div>
              <div className="font-mono text-sm tabular-nums">{d.slice(8)}</div>
              <div className="text-[10px]">{s.code ?? (s.sundayJob ? "S" : "·")}</div>
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">
        {formatDateShort(view)} · {shift.label}
      </p>
      {plan.notes[0] ? <p className="text-sm">{plan.notes[0]}</p> : null}
      <Badge tone={plan.loadMode === "minimum" ? "warn" : "ok"}>{plan.loadMode} load · {plan.availableStudyMinutes}m free</Badge>

      <Tabs defaultValue="timeline">
        <TabsList>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="add">Add</TabsTrigger>
        </TabsList>
        <TabsContent value="timeline" className="mt-3 space-y-1">
          {plan.blocks
            .slice()
            .sort((a, b) => parseHm(a.start) - parseHm(b.start))
            .map((b) => (
              <div key={b.id} className="grid grid-cols-[64px_1fr] gap-2 text-sm">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{b.start}</span>
                <div className="rounded-md bg-muted px-3 py-2">
                  <p className="font-medium">{b.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {b.start}–{b.end} · {b.kind}
                  </p>
                </div>
              </div>
            ))}
          {plan.windows.map((w) => (
            <div key={`${w.start}${w.end}`} className="grid grid-cols-[64px_1fr] gap-2 text-sm">
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{w.start}</span>
              <div className="rounded-md px-3 py-2 shadow-[var(--shadow-border)]">
                Free {w.minutes}m · {w.reason}
              </div>
            </div>
          ))}
        </TabsContent>
        <TabsContent value="tasks" className="mt-3 space-y-2">
          {state.tasks.filter((t) => t.date === view).length === 0 ? (
            <p className="text-sm text-muted-foreground">No tasks. Rebuild from Home if the day looks empty.</p>
          ) : null}
          {state.tasks
            .filter((t) => t.date === view)
            .sort((a, b) => parseHm(a.start) - parseHm(b.start))
            .map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
        </TabsContent>
        <TabsContent value="add" className="mt-3 space-y-3">
          <AddTaskForm date={view} />
          <AddCommitmentForm date={view} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TaskRow({ task }: { task: Task }) {
  const setStatus = useAppStore((s) => s.setTaskStatus);
  const pin = useAppStore((s) => s.togglePin);
  const reschedule = useAppStore((s) => s.rescheduleTask);
  const [move, setMove] = useState(false);
  const [start, setStart] = useState(task.start);
  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-medium">{task.title}</p>
            <p className="font-mono text-xs tabular-nums text-muted-foreground">
              {task.start}–{task.end} · {task.status}
              {task.pinned ? " · pinned" : ""}
            </p>
          </div>
          <Badge tone="mute">{task.category}</Badge>
        </div>
        {task.explanation ? <p className="text-xs text-muted-foreground">{task.explanation}</p> : null}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => setStatus(task.id, "completed", { actualMinutes: task.plannedMinutes })}>
            Done
          </Button>
          <Button size="sm" variant="outline" onClick={() => setStatus(task.id, "partial", { actualMinutes: Math.round(task.plannedMinutes / 2) })}>
            Partial
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setStatus(task.id, "skipped", { skipReason: "manual" })}>
            Skip
          </Button>
          <Button size="sm" variant="ghost" onClick={() => pin(task.id)}>
            {task.pinned ? "Unpin" : "Pin"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMove((v) => !v)}>
            Move
          </Button>
        </div>
        {move ? (
          <div className="flex gap-2">
            <Input value={start} onChange={(e) => setStart(e.target.value)} placeholder="HH:MM" />
            <Button
              size="sm"
              onClick={() => {
                const endMin = parseHm(start) + task.plannedMinutes;
                const end = `${String(Math.floor((endMin % 1440) / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
                reschedule(task.id, task.date, start, end, "Manual move");
                setMove(false);
                toast("Task moved");
              }}
            >
              Save
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function AddTaskForm({ date }: { date: string }) {
  const upsert = useAppStore((s) => s.upsertTask);
  const state = useAppStore();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("10:00");
  const [minutes, setMinutes] = useState(30);
  const [category, setCategory] = useState<TaskCategory>("study");
  return (
    <Card>
      <CardContent className="space-y-2">
        <Label>Title</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Start</Label>
            <Input value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <Label>Minutes</Label>
            <Input type="number" value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 0)} />
          </div>
        </div>
        <Label>Category</Label>
        <Input value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)} />
        <Button
          className="w-full"
          onClick={() => {
            if (!title.trim()) return;
            const endMin = parseHm(start) + minutes;
            const end = `${String(Math.floor((endMin % 1440) / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
            const task: Task = {
              id: uid("tsk"),
              title: title.trim(),
              category,
              date,
              start,
              end,
              plannedMinutes: minutes,
              priority: 2,
              status: "upcoming",
              notes: "",
              repeats: false,
              generated: false,
              pinned: true,
              rescheduleHistory: [],
              userEdited: true,
            };
            const conflict = detectConflict(task, state);
            if (conflict) {
              toast(conflict);
            }
            const warn = upsert(task);
            if (warn) toast(warn);
            else toast("Saved");
            setTitle("");
          }}
        >
          Save task
        </Button>
        <p className="text-xs text-muted-foreground">Conflicts with work, sleep, or commute are warned. Nothing is overwritten silently.</p>
      </CardContent>
    </Card>
  );
}

function AddCommitmentForm({ date }: { date: string }) {
  const add = useAppStore((s) => s.addCommitment);
  const remove = useAppStore((s) => s.removeCommitment);
  const list = useAppStore((s) => s.commitments);
  const generateRange = useAppStore((s) => s.generateRange);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("16:00");
  const [end, setEnd] = useState("17:00");
  const [weekly, setWeekly] = useState(false);
  return (
    <Card>
      <CardContent className="space-y-2">
        <p className="font-medium">Blocked commitment</p>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Family / errand / class" />
        <div className="grid grid-cols-2 gap-2">
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <Button size="sm" variant={weekly ? "default" : "outline"} onClick={() => setWeekly((v) => !v)}>
          {weekly ? "Repeats weekly" : "This date only"}
        </Button>
        <Button
          className="w-full"
          variant="outline"
          onClick={() => {
            if (!title.trim()) return;
            add({
              title: title.trim(),
              date,
              start,
              end,
              repeatsWeekly: weekly,
              weekday: weekdayKey(date),
              blocked: true,
              notes: "",
            });
            generateRange(date, 7);
            setTitle("");
            toast("Blocked on the planner");
          }}
        >
          Block this time
        </Button>
        {list.map((c) => (
          <div key={c.id} className="flex items-center justify-between text-sm">
            <span>
              {c.title} · {c.start}–{c.end}
            </span>
            <Button size="sm" variant="ghost" onClick={() => remove(c.id)}>
              Remove
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
