import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck2, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Lock, PencilLine, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AttendanceDetailDialog, STATUS_META, shiftLabel, workBreakdown } from "@/components/attendance-detail-dialog";
import { useClock } from "@/hooks/use-clock";
import { attendanceDaysForMonth, type AttendanceDayView } from "@/lib/shiftlife/attendance-selectors";
import { buildCalendarCell, buildMonthStats, classifyAttendance, holidayTone, monthHolidayRows, type AttendanceKind, type CalendarCell, type CalendarMode, type CalendarStyle, type CalendarTone } from "@/lib/shiftlife/calendar-model";
import { computeMonthlySalaryFromRecords } from "@/lib/shiftlife/attendance-selectors";
import { computeDailyEarning } from "@/lib/shiftlife/salary-engine";
import { HOLIDAY_CATEGORIES, HOLIDAY_CATEGORY_META } from "@/lib/shiftlife/holiday-colors";
import { useAppStore } from "@/lib/shiftlife/store";
import { addDaysKey, endOfMonthKey, formatDateLong, formatDuration, monthGrid, monthLabel, startOfMonthKey, weekdayName } from "@/lib/shiftlife/time";
import type { HolidayCategory, HolidayDefinition } from "@/lib/shiftlife/attendance-types";

export const Route = createFileRoute("/calendar")({ component: CalendarPage });

const MODE_KEY = "shiftlife-calendar-mode";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KIND_LABEL: Record<AttendanceKind, string> = { present: "Present", half: "Half day", absent: "Absent", leave: "On leave", holiday: "Holiday", off: "Weekly off", missing: "Missing punch", unmarked: "Not marked" };
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

function CalendarPage() {
  const { dateKey } = useClock();
  const state = useAppStore();
  const [mode, setModeState] = useState<CalendarMode>("calendar");
  const [month, setMonth] = useState(startOfMonthKey(dateKey));
  const [selected, setSelected] = useState(dateKey);
  const [dir, setDir] = useState<"next" | "prev" | "none">("none");
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // Restore the last used mode after mount (keeps server and client markup identical).
  useEffect(() => {
    try { if (localStorage.getItem(MODE_KEY) === "attendance") setModeState("attendance"); } catch { /* storage unavailable */ }
  }, []);
  const setMode = (next: CalendarMode) => {
    setModeState(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* storage unavailable */ }
  };

  const monthStr = month.slice(0, 7);
  const days = useMemo(() => attendanceDaysForMonth(state, month), [state, month]);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const cells = useMemo(() => monthGrid(month).map((date) => buildCalendarCell({ date, month, today: dateKey, mode, day: byDate.get(date) })), [month, dateKey, mode, byDate]);
  const stats = useMemo(() => buildMonthStats(days, dateKey), [days, dateKey]);
  const holidayRows = useMemo(() => monthHolidayRows(days), [days]);
  const gross = useMemo(() => computeMonthlySalaryFromRecords(monthStr, state.attendanceRecords, days.length, state.salaryConfig, state).grossEarnings, [monthStr, days.length, state]);

  const selectedDay = byDate.get(selected) ?? days[0];
  const selectedCell = cells.find((c) => c.date === selectedDay?.date);
  const selectedHoliday = selectedDay?.holiday ?? null;

  const goMonth = (target: string) => {
    const next = startOfMonthKey(target);
    if (next === month) return;
    setDir(next > month ? "next" : "prev");
    setMonth(next);
    setSelected(next.slice(0, 7) === dateKey.slice(0, 7) ? dateKey : next);
  };
  const step = (n: 1 | -1) => goMonth(n === 1 ? addDaysKey(endOfMonthKey(month), 1) : addDaysKey(month, -1));
  const goToday = () => { setDir(startOfMonthKey(dateKey) > month ? "next" : "prev"); setMonth(startOfMonthKey(dateKey)); setSelected(dateKey); };

  const pick = (cell: CalendarCell) => {
    if (!cell.inMonth) return;
    if (cell.locked) {
      toast(`${weekdayName(cell.date, "long")} is a weekly off`, { description: "Locked — enable Sunday job or a working-day override if you work this day." });
      return;
    }
    setSelected(cell.date);
  };

  return (
    <div className="space-y-4 pb-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Roster</p>
          <h1 className="text-3xl">Calendar</h1>
          <p className="mt-1 text-sm text-muted-foreground">{mode === "calendar" ? "Shifts, weekly offs and paid / unpaid holidays." : "Your calendar with what you actually worked: P, A, L, HD, OT."}</p>
        </div>
        <Link to="/attendance"><Button size="sm" variant="outline"><CalendarCheck2 className="mr-1.5 size-4" />Attendance</Button></Link>
      </div>

      <div className="cal-mode" role="group" aria-label="Calendar mode">
        <button type="button" aria-pressed={mode === "calendar"} onClick={() => setMode("calendar")}>Calendar</button>
        <button type="button" aria-pressed={mode === "attendance"} onClick={() => setMode("attendance")}>With attendance</button>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {mode === "calendar" ? (
          <>
            <Stat label="Working" value={String(stats.workingDays)} tone="work" />
            <Stat label="Weekly off" value={String(stats.weeklyOffs)} tone="sunday-off" />
            <Stat label="Paid hol." value={String(stats.holidays.paid)} tone="gazetted" />
            <Stat label="Unpaid hol." value={String(stats.holidays.unpaid)} tone="custom" />
          </>
        ) : (
          <>
            <Stat label="Present" value={String(stats.present)} tone="present" />
            <Stat label="Half day" value={String(stats.half)} tone="half" />
            <Stat label="Absent" value={String(stats.absent)} tone="absent" />
            <Stat label="Leave" value={String(stats.leave)} tone="leave" />
            <Stat label="OT" value={formatDuration(stats.otMinutes)} tone="present" />
            <Stat label="Late" value={String(stats.late)} tone="half" />
            <Stat label="Not marked" value={String(stats.unmarked)} tone="unmarked" />
            <Stat label="Gross" value={inr(gross)} tone="work" small />
          </>
        )}
      </div>

      <div className="cal-shell p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => step(-1)}><ChevronLeft className="size-4" /></Button>
          <button type="button" className="flex min-w-0 items-center gap-1.5 rounded-xl px-3 py-1.5 hover:bg-muted" onClick={() => setPickerOpen(true)} aria-label="Pick month and year">
            <CalendarDays className="size-4 text-muted-foreground" />
            <span className="font-display text-xl">{monthLabel(month)}</span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </button>
          <Button size="icon" variant="outline" aria-label="Next month" onClick={() => step(1)}><ChevronRight className="size-4" /></Button>
        </div>
        {(monthStr !== dateKey.slice(0, 7) || selected !== dateKey) && (
          <div className="mb-3 flex justify-center"><Button size="sm" variant="ghost" onClick={goToday}>Jump to today</Button></div>
        )}

        <div className="cal-dow">{WEEKDAYS.map((d) => <span key={d} data-sunday={d === "Sun"}>{d}</span>)}</div>
        <div
          key={monthStr}
          className="cal-grid"
          data-dir={dir}
          onTouchStart={(e) => { const t = e.touches[0]; touch.current = t ? { x: t.clientX, y: t.clientY } : null; }}
          onTouchEnd={(e) => {
            const start = touch.current; touch.current = null;
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x; const dy = t.clientY - start.y;
            if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
          }}
        >
          {cells.map((c) => <DayCell key={c.date} cell={c} active={selected === c.date} onPick={() => pick(c)} />)}
        </div>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">Swipe left / right to change month</p>
      </div>

      {selectedDay && selectedCell && (
        <SelectedPanel
          day={selectedDay}
          cell={selectedCell}
          mode={mode}
          onMarkAttendance={() => setAttendanceOpen(true)}
          onAddHoliday={() => { setEditingHolidayId(null); setHolidayOpen(true); }}
          onEditHoliday={() => { if (selectedHoliday) { setEditingHolidayId(selectedHoliday.id); setHolidayOpen(true); } }}
        />
      )}

      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-display text-xl">Holidays this month</h2><span className="text-xs text-muted-foreground">{holidayRows.length ? `${stats.holidays.total} day${stats.holidays.total === 1 ? "" : "s"} off · ${holidayRows.length} events` : "None"}</span></div>
          {holidayRows.length === 0 && <p className="text-sm text-muted-foreground">No holidays in {monthLabel(month)}. Select a date above to add a company or custom holiday.</p>}
          <div className="space-y-2">
            {holidayRows.map((r) => (
              <button key={`${r.date}-${r.holiday.id}`} type="button" className="cal-hol" data-tone={r.tone} data-paid={r.working ? "true" : String(r.holiday.paid)} data-active={selected === r.date} onClick={() => setSelected(r.date)}>
                <span className="cal-hol-date" data-tone={r.tone}><strong>{r.date.slice(8)}</strong><span>{weekdayName(r.date)}</span></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.holiday.name}</span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    <span className="cal-chip" data-tone={r.tone}>{r.working ? "Working day" : r.eventOnly ? "Restricted · event" : HOLIDAY_CATEGORY_META[r.holiday.category].label.replace(" Holiday", "")}</span>
                    {!r.working && !r.eventOnly && <span className="cal-chip" data-tone={r.holiday.paid ? "present" : "absent"}>{r.holiday.paid ? "Paid" : "Unpaid"}</span>}
                    {r.eventOnly && <span className="cal-chip" data-tone="work">Not a day off</span>}
                    {!r.working && !r.holiday.verified && <span className="cal-chip" data-tone="missing">Confirm date</span>}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Legend mode={mode} />

      <Dialog open={holidayOpen} onOpenChange={setHolidayOpen}>
        <HolidayDialog key={`${selected}-${editingHolidayId ?? "new"}`} date={selected} holiday={editingHolidayId ? state.holidays.find((h) => h.id === editingHolidayId) ?? null : null} onClose={() => setHolidayOpen(false)} />
      </Dialog>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <MonthPicker month={month} today={dateKey} onPick={(m) => { goMonth(m); setPickerOpen(false); }} />
      </Dialog>

      <Dialog open={attendanceOpen} onOpenChange={setAttendanceOpen}>
        {selectedDay && <AttendanceDetailDialog key={selectedDay.date} day={selectedDay} canEdit={!selectedCell?.locked} onClose={() => setAttendanceOpen(false)} />}
      </Dialog>
    </div>
  );
}

function Stat({ label, value, tone, small }: { label: string; value: string; tone: CalendarTone; small?: boolean }) {
  return <div className="cal-stat" data-tone={tone}><strong style={small ? { fontSize: "0.9rem" } : undefined}>{value}</strong><span>{label}</span></div>;
}

function DayCell({ cell, active, onPick }: { cell: CalendarCell; active: boolean; onPick: () => void }) {
  const showMarkers = cell.marker || cell.late || cell.manual;
  return (
    <button
      type="button"
      className="cal-cell"
      data-tone={cell.tone}
      data-style={cell.style}
      data-locked={cell.locked}
      data-outside={!cell.inMonth}
      data-selected={active && cell.inMonth}
      data-today={cell.isToday}
      data-sunday={cell.weekday === 0}
      aria-label={cell.aria}
      aria-pressed={active}
      aria-disabled={cell.locked || !cell.inMonth}
      tabIndex={cell.inMonth ? 0 : -1}
      onClick={onPick}
    >
      <span className="cal-top">
        <span className="cal-num">{cell.day}</span>
        {cell.locked ? <Lock className="size-2.5 shrink-0 text-muted-foreground" aria-hidden /> : showMarkers ? (
          <span className="cal-dots" aria-hidden>
            {cell.marker && <span className="cal-dot" data-tone={cell.marker} />}
            {cell.late && <span className="cal-dot" data-kind="late" />}
            {cell.manual && <span className="cal-dot" data-kind="manual" />}
          </span>
        ) : null}
      </span>
      <span className="cal-mid">{cell.badge && <span className="cal-badge" data-tone={cell.badge.tone}>{cell.badge.text}</span>}</span>
      <span className="cal-bottom">
        {cell.otMinutes > 0 ? <span className="cal-ot">+{Math.round((cell.otMinutes / 60) * 10) / 10}h</span> : cell.caption ? <span className="cal-caption">{cell.caption}</span> : null}
      </span>
    </button>
  );
}

function SelectedPanel({ day, cell, mode, onMarkAttendance, onAddHoliday, onEditHoliday }: {
  day: AttendanceDayView; cell: CalendarCell; mode: CalendarMode;
  onMarkAttendance: () => void; onAddHoliday: () => void; onEditHoliday: () => void;
}) {
  const state = useAppStore();
  const removeHoliday = state.removeHoliday;
  const holiday = day.holiday;
  const rec = day.record;
  const att = rec ? classifyAttendance(rec) : null;
  const earning = rec ? (rec.dailyEarningOverride ?? computeDailyEarning(rec.date, rec.computed, state.salaryConfig, rec.shiftCode === "SUNDAY" ? state.sundayJob.payInr : undefined).totalEarning) : null;
  const rosterText = day.workingOverride
    ? `Working-day override · ${day.workingOverride.name}`
    : cell.locked
      ? `${weekdayName(day.date, "long")} · weekly off (locked)`
      : day.predictedShift.sundayJob
        ? `Sunday job · ${state.sundayJob.start}–${state.sundayJob.end}`
        : day.predictedShift.kind === "LEAVE"
          ? "Planned leave"
          : shiftLabel(day.predictedShift.code, day.predictedShift.label);

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div><p className="eyebrow">Selected date</p><h2 className="font-display text-xl">{formatDateLong(day.date)}</h2></div>
          <span className="cal-chip" data-tone={cell.tone}>{day.predictedShift.code ? `${day.predictedShift.code} shift` : cell.locked ? "Off" : day.predictedShift.sundayJob ? "Sunday job" : "—"}</span>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-border p-3">
          <span className="cal-swatch" data-tone={cell.tone} data-style={cell.style}>{cell.badge?.text ?? ""}</span>
          <div className="min-w-0"><p className="text-sm font-medium">{rosterText}</p><p className="text-xs text-muted-foreground">Roster</p></div>
        </div>

        {holiday ? (
          <div className="rounded-2xl border border-border p-3" style={{ borderColor: "color-mix(in oklab, var(--tone) 40%, var(--border))" }} data-tone={holidayTone(holiday)}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="font-medium">{holiday.name}</p><p className="text-xs text-muted-foreground">{HOLIDAY_CATEGORY_META[holiday.category].label}{holiday.recurringAnnually ? " · every year" : ""}{!holiday.verified ? " · confirm exact date" : ""}</p></div>
              <span className="cal-chip shrink-0" data-tone={holiday.paid ? "present" : "absent"}>{holiday.paid ? "Paid" : "Unpaid"}</span>
            </div>
            {holiday.description && <p className="mt-2 text-xs text-muted-foreground">{holiday.description}</p>}
          </div>
        ) : !day.workingOverride && !cell.locked && day.events.length === 0 ? <p className="text-sm text-muted-foreground">No holiday on this date.</p> : null}

        {day.events.map((e) => (
          <div key={e.id} className="rounded-2xl border border-dashed border-border p-3" data-tone={holidayTone(e)}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{e.name}</p>
                <p className="text-xs text-muted-foreground">
                  {e.enabled ? HOLIDAY_CATEGORY_META[e.category].label : "Restricted (optional) — festival event, not a day off"}
                  {!e.verified ? " · confirm exact date" : ""}
                </p>
              </div>
              {!e.enabled && (
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => { state.toggleHoliday(e.id, true); toast(`${e.name} is now a day off`); }}>
                  Take day off
                </Button>
              )}
            </div>
            {e.description && <p className="mt-2 text-xs text-muted-foreground">{e.description}</p>}
          </div>
        ))}

        {mode === "attendance" && (
          <div className="space-y-2 rounded-2xl border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2"><span className="cal-badge" data-tone={att?.tone ?? "unmarked"}>{att?.letter ?? "–"}</span><span className="text-sm font-medium">{att ? KIND_LABEL[att.kind] : cell.locked ? "Weekly off" : "No attendance recorded"}</span></div>
              {rec?.isManuallyAdjusted && <span className="cal-chip" data-tone="leave">Manual</span>}
            </div>
            {rec && (
              <>
                {(rec.punchIn || rec.punchOut) && <p className="text-sm">{rec.punchIn ?? "—"} → {rec.punchOut ?? "—"} <span className="text-muted-foreground">· {workBreakdown(rec.computed.workedMinutes, rec.computed.overtimeMinutes)}</span></p>}
                <div className="flex flex-wrap gap-1.5">{rec.computed.statusTags.filter((t) => t !== "manually-adjusted").map((t) => <span key={t} className="cal-chip" data-tone={t === "present" ? "present" : t === "absent" ? "absent" : t === "half-day" || t === "late" ? "half" : t === "on-leave" ? "leave" : t === "overtime" ? "present" : t === "missing-punch" || t === "incomplete" ? "missing" : "work"}>{STATUS_META[t].label}</span>)}</div>
                {earning !== null && <p className="text-xs text-muted-foreground">Daily earning {inr(earning)} (before monthly deductions)</p>}
                {rec.notes && <p className="text-xs text-muted-foreground">Note: {rec.notes}</p>}
              </>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {mode === "attendance" && !cell.locked && <Button className="flex-1" onClick={onMarkAttendance}><PencilLine className="mr-1.5 size-4" />{rec ? "Edit attendance" : "Mark attendance"}</Button>}
          <Button className="flex-1" variant={mode === "attendance" ? "outline" : "default"} onClick={onAddHoliday}><Plus className="mr-1.5 size-4" />{holiday ? "Add another holiday" : "Add holiday"}</Button>
          {holiday && <Button variant="outline" onClick={onEditHoliday}>Edit</Button>}
        </div>
        {mode === "calendar" && !cell.locked && <Button variant="ghost" className="w-full" onClick={onMarkAttendance}><PencilLine className="mr-1.5 size-4" />{rec ? "Edit attendance for this day" : "Mark attendance for this day"}</Button>}
        {holiday?.source === "custom" && <Button variant="ghost" className="w-full text-destructive hover:bg-destructive/10" onClick={() => { removeHoliday(holiday.id); toast("Holiday removed"); }}><Trash2 className="mr-1.5 size-4" />Delete custom holiday</Button>}
      </CardContent>
    </Card>
  );
}

function Swatch({ tone, style, text }: { tone: CalendarTone; style?: CalendarStyle; text?: string }) {
  return <span className="cal-swatch" data-tone={tone} data-style={style ?? "solid"}>{text}</span>;
}

function Legend({ mode }: { mode: CalendarMode }) {
  const roster: Array<[CalendarTone, CalendarStyle, string, string]> = [
    ["shift-a", "plain", "A", "A shift"], ["shift-b", "plain", "B", "B shift"], ["shift-c", "plain", "C", "C shift"], ["sunday-job", "solid", "SJ", "Sunday job"],
    ["sunday-off", "hatch", "", "Sunday off · locked"], ["weekly-off", "hatch", "", "Other weekly off"], ["planned-leave", "dashed", "LV", "Planned leave"], ["working-override", "dashed", "W", "Working-day override"],
    ["national", "solid", "", "National · paid"], ["gazetted", "solid", "", "Gazetted · paid"], ["optional", "solid", "", "Optional · paid"], ["company", "solid", "", "Company · paid"], ["custom", "solid", "", "Custom · paid"], ["gazetted", "dashed", "", "Any holiday · unpaid"],
  ];
  const attendance: Array<[CalendarTone, CalendarStyle, string, string]> = [
    ["present", "solid", "P", "Present"], ["half", "solid", "HD", "Half day"], ["absent", "dashed", "A", "Absent"], ["leave", "solid", "L", "Leave · paid"],
    ["leave", "dashed", "L", "Leave · unpaid"], ["gazetted", "solid", "H", "Holiday · paid"], ["gazetted", "dashed", "H", "Holiday · unpaid"], ["sunday-off", "hatch", "OFF", "Weekly off"],
    ["missing", "dashed", "!", "Missing punch"], ["unmarked", "dashed", "–", "Not marked yet"], ["work", "plain", "", "Upcoming · shown as \"A shift\""],
  ];
  return (
    <details className="section-card" open>
      <summary className="cursor-pointer text-sm font-semibold">Colour guide</summary>
      <div className="mt-3 space-y-3">
        <div className="cal-legend">{(mode === "calendar" ? roster : attendance).map(([tone, style, text, label]) => <div key={label} className="cal-legend-item"><Swatch tone={tone} style={style} text={text} />{label}</div>)}</div>
        {mode === "attendance" && (
          <div className="cal-legend border-t border-border pt-3">
            <div className="cal-legend-item"><span className="cal-ot">+2h</span>Overtime earned</div>
            <div className="cal-legend-item"><span className="cal-dot" data-kind="late" />Punched in late</div>
            <div className="cal-legend-item"><span className="cal-dot" data-kind="manual" />Manually edited</div>
            <div className="cal-legend-item"><span className="cal-dot" data-tone="company" />Worked on a holiday / off</div>
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">Solid fill = paid · dashed border = unpaid / needs attention · diagonal stripes = weekly off (locked).</p>
      </div>
    </details>
  );
}

function MonthPicker({ month, today, onPick }: { month: string; today: string; onPick: (monthKey: string) => void }) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const activeMonth = Number(month.slice(5, 7));
  const activeYear = Number(month.slice(0, 4));
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  return (
    <DialogContent title="Jump to month">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Button size="icon" variant="outline" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}><ChevronLeft className="size-4" /></Button>
          <span className="font-display text-2xl tabular-nums">{year}</span>
          <Button size="icon" variant="outline" aria-label="Next year" onClick={() => setYear((y) => y + 1)}><ChevronRight className="size-4" /></Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MONTHS.map((name, i) => (
            <button key={name} type="button" className="cal-month-btn" data-active={year === activeYear && i + 1 === activeMonth} data-current={year === todayYear && i + 1 === todayMonth} onClick={() => onPick(`${year}-${String(i + 1).padStart(2, "0")}-01`)}>{name}</button>
          ))}
        </div>
      </div>
    </DialogContent>
  );
}

function HolidayDialog({ date, holiday, onClose }: { date: string; holiday: HolidayDefinition | null; onClose: () => void }) {
  const state = useAppStore();
  const [name, setName] = useState(holiday?.name ?? "");
  const [category, setCategory] = useState<HolidayCategory>(holiday?.category ?? "company");
  const [dateValue, setDateValue] = useState(holiday?.date ?? date);
  const [recurring, setRecurring] = useState(holiday?.recurringAnnually ?? false);
  const [paid, setPaid] = useState(holiday?.paid ?? true);
  const [enabled, setEnabled] = useState(holiday?.enabled ?? true);
  const [description, setDescription] = useState(holiday?.description ?? "");
  return (
    <DialogContent title={holiday ? "Edit holiday" : `Add holiday · ${date}`} className="max-h-[88dvh] overflow-y-auto">
      <div className="space-y-3">
        <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Company holiday / leave day" /></div>
        <div><Label>Category</Label><div className="mt-2 flex flex-wrap gap-1.5">{HOLIDAY_CATEGORIES.filter((x) => x !== "national" && x !== "gazetted").map((c) => <Button key={c} size="sm" variant={category === c ? "default" : "outline"} onClick={() => setCategory(c)}>{HOLIDAY_CATEGORY_META[c].label}</Button>)}</div>{category === "working" && <p className="mt-2 text-xs text-muted-foreground">A working-day override cancels a weekly off for this date. It is not paid as a holiday.</p>}</div>
        <div><Label>Date</Label><Input type="date" value={dateValue} onChange={(e) => setDateValue(e.target.value)} /></div>
        {category !== "working" && <div className="flex items-center justify-between"><span className="text-sm">Paid holiday</span><Switch checked={paid} onCheckedChange={setPaid} /></div>}
        <div className="flex items-center justify-between"><span className="text-sm">Repeat every year</span><Switch checked={recurring} onCheckedChange={setRecurring} /></div>
        <div className="flex items-center justify-between"><span className="text-sm">Enabled</span><Switch checked={enabled} onCheckedChange={setEnabled} /></div>
        <div><Label>Description <span className="text-muted-foreground">(optional)</span></Label><Input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <Button className="w-full" onClick={() => {
          if (!name.trim() || !dateValue) return toast("Name and date are required");
          const payload = { name: name.trim(), category, monthDay: recurring ? dateValue.slice(5) : undefined, date: recurring ? undefined : dateValue, recurringAnnually: recurring, paid: category === "working" ? false : paid, enabled, description: description.trim() || undefined };
          if (holiday) state.updateHoliday(holiday.id, payload); else state.addHoliday(payload);
          toast(holiday ? "Holiday updated" : "Holiday added");
          onClose();
        }}>{holiday ? "Save holiday" : "Add holiday"}</Button>
      </div>
    </DialogContent>
  );
}
