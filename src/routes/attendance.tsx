import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock3, Edit3, LockKeyhole, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useClock } from "@/hooks/use-clock";
import { attendanceDaysForMonth } from "@/lib/shiftlife/attendance-selectors";
import { computeDailyEarning } from "@/lib/shiftlife/salary-engine";
import { findOpenOvernightRecord } from "@/lib/shiftlife/attendance-actions";
import { useAppStore } from "@/lib/shiftlife/store";
import { addDaysKey, formatDateLong, monthLabel, startOfMonthKey } from "@/lib/shiftlife/time";
import type { AttendanceStatusTag } from "@/lib/shiftlife/attendance-types";
import { AttendanceDetailDialog, STATUS_META, StatusBadges, shiftLabel, workBreakdown } from "@/components/attendance-detail-dialog";

export const Route = createFileRoute("/attendance")({ component: AttendancePage });

function AttendancePage() {
  const { dateKey, clock } = useClock();
  const state = useAppStore();
  const [month, setMonth] = useState(startOfMonthKey(dateKey));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AttendanceStatusTag | "all">("all");

  const days = useMemo(() => attendanceDaysForMonth(state, month), [state, month]);
  const visible = useMemo(() => days.filter((day) => {
    const r = day.record;
    const tags = r?.computed.statusTags ?? (day.holiday ? ["holiday"] : day.weeklyOff ? ["weekly-off"] : []);
    const matchesStatus = filter === "all" || tags.includes(filter);
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || day.date.includes(q) || formatDateLong(day.date).toLowerCase().includes(q) || shiftLabel(r?.shiftCode ?? day.predictedShift.code, day.predictedShift.label).toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  }), [days, filter, search]);

  const today = days.find((d) => d.date === dateKey);
  const selected = selectedDate ? days.find((d) => d.date === selectedDate) ?? null : null;
  const canEditSelected = Boolean(selected && (!selected.weeklyOff || selected.predictedShift.sundayJob || selected.holiday));

  return (
    <div className="space-y-4 pb-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Work log</p>
          <h1 className="text-3xl">Attendance</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every calendar date is represented. Tap any editable date to open its complete record.</p>
        </div>
        <Clock3 className="size-6 text-muted-foreground" />
      </div>

      {today && <TodayPunchCard day={today} clock={clock} onOpen={() => setSelectedDate(dateKey)} />}

      <div className="section-card space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Month</p>
            <h2 className="font-display text-xl">{monthLabel(month)}</h2>
          </div>
          <div className="flex gap-1">
            <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => setMonth(startOfMonthKey(addDaysKey(month, -1)))}><ChevronLeft className="size-4" /></Button>
            <Button size="icon" variant="outline" aria-label="Next month" onClick={() => setMonth(startOfMonthKey(addDaysKey(month, 32)))}><ChevronRight className="size-4" /></Button>
          </div>
        </div>
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search date, day or shift" />
        <div className="flex gap-1 overflow-x-auto pb-1">
          <Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>All</Button>
          {(["present", "half-day", "absent", "on-leave", "holiday", "overtime", "missing-punch"] as AttendanceStatusTag[]).map((tag) => (
            <Button key={tag} size="sm" className="shrink-0" variant={filter === tag ? "default" : "outline"} onClick={() => setFilter(tag)}>{STATUS_META[tag].label}</Button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        {visible.map((day) => {
          const r = day.record;
          const tags = r?.computed.statusTags ?? (day.holiday ? ["holiday"] : day.weeklyOff ? ["weekly-off"] : []);
          const locked = day.weeklyOff && !day.predictedShift.sundayJob && !day.holiday;
          const earning = r ? (r.dailyEarningOverride ?? computeDailyEarning(day.date, r.computed, state.salaryConfig, r.shiftCode === "SUNDAY" ? state.sundayJob.payInr : undefined).totalEarning) : null;
          return (
            <button
              key={day.date}
              type="button"
              disabled={locked}
              onClick={() => setSelectedDate(day.date)}
              className={`date-row ${locked ? "date-row-locked" : ""}`}
            >
              <div className="date-row-date">
                <strong>{day.date.slice(8)}</strong>
                <span>{formatDateLong(day.date).split(",")[0]}</span>
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{r ? (r.punchIn && r.punchOut ? `${r.punchIn} → ${r.punchOut}` : r.isLeave ? "Leave" : r.holidayName ?? "Attendance") : locked ? "Weekly off" : "No attendance recorded"}</span>
                  {locked ? <LockKeyhole className="size-3.5 shrink-0 text-muted-foreground" /> : <Edit3 className="size-3.5 shrink-0 text-muted-foreground" />}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>{shiftLabel(r?.shiftCode ?? day.predictedShift.code, day.predictedShift.label)}</span>
                  {r?.computed.workedMinutes ? <span>{workBreakdown(r.computed.workedMinutes, r.computed.overtimeMinutes)}</span> : null}
                </div>
                {tags.length > 0 && <div className="mt-1"><StatusBadges tags={tags} /></div>}
              </div>
              <div className="hidden text-right sm:block">{earning !== null ? <span className="font-mono text-xs">₹{earning.toFixed(2)}</span> : <Plus className="ml-auto size-4 text-muted-foreground" />}</div>
            </button>
          );
        })}
      </div>

      <Dialog open={Boolean(selectedDate)} onOpenChange={(open) => !open && setSelectedDate(null)}>
        {selected && <AttendanceDetailDialog key={selected.date} day={selected} canEdit={canEditSelected} onClose={() => setSelectedDate(null)} />}
      </Dialog>
    </div>
  );
}

function TodayPunchCard({ day, clock, onOpen }: { day: ReturnType<typeof attendanceDaysForMonth>[number]; clock: string; onOpen: () => void }) {
  const state = useAppStore();
  const r = day.record;
  const locked = day.weeklyOff && !day.predictedShift.sundayJob && !day.holiday;
  // Night (C) shift: you punched in yesterday at 22:00 and punch out today ~06:00.
  const openOvernight = findOpenOvernightRecord(state, day.date);
  const working = Boolean(openOvernight) || Boolean(r?.punchIn && !r.punchOut);
  const finished = !openOvernight && Boolean(r?.punchIn && r.punchOut);
  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div><p className="eyebrow">Today · {day.date}</p><h2 className="font-display text-2xl">{working ? "Currently working" : finished ? "Shift completed" : locked ? "Weekly off" : "Ready to punch"}</h2></div>
          <Badge variant="secondary">{openOvernight ? shiftLabel(openOvernight.shiftCode) : shiftLabel(r?.shiftCode ?? day.predictedShift.code, day.predictedShift.label)}</Badge>
        </div>
        {openOvernight && <p className="text-sm text-muted-foreground">Punched in {openOvernight.punchIn} on {openOvernight.date} · {clock} now. Punch out will close that night shift.</p>}
        {!openOvernight && r?.punchIn && <p className="text-sm text-muted-foreground">{r.punchIn}{r.punchOut ? ` → ${r.punchOut} · ${workBreakdown(r.computed.workedMinutes, r.computed.overtimeMinutes)}` : ` · ${clock} now`}</p>}
        {!locked && !openOvernight && !r?.punchIn && <Button className="w-full" onClick={() => state.punchIn(day.date)}>Punch in · {clock}</Button>}
        {!locked && working && <Button className="w-full" onClick={() => state.punchOut(day.date)}>Punch out · {clock}</Button>}
        {r && <Button variant="outline" className="w-full" onClick={onOpen}>Open details & edit</Button>}
        {openOvernight && !r && <p className="text-xs text-muted-foreground">Open yesterday's record from the list below to correct it manually.</p>}
      </CardContent>
    </Card>
  );
}

