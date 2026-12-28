import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useClock } from "@/hooks/use-clock";
import { computeMonthlySalaryFromRecords, summarizeMonth } from "@/lib/shiftlife/attendance-selectors";
import { resolveOtHourlyRate } from "@/lib/shiftlife/salary-engine";
import { useAppStore } from "@/lib/shiftlife/store";
import { addDaysKey, formatDuration, monthLabel, startOfMonthKey } from "@/lib/shiftlife/time";

export const Route = createFileRoute("/salary")({ component: SalaryPage });

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function SalaryPage() {
  const { dateKey } = useClock();
  const state = useAppStore();
  const [month, setMonth] = useState(startOfMonthKey(dateKey));
  const key = month.slice(0, 7);
  const current = key === dateKey.slice(0, 7);
  const snapshot = state.salaryHistory.find((x) => x.month === key);
  const liveBreakdown = useMemo(() => computeMonthlySalaryFromRecords(key, state.attendanceRecords, Number(new Date(Number(key.slice(0,4)), Number(key.slice(5,7)), 0).getDate()), state.salaryConfig, state), [key, state.attendanceRecords, state.salaryConfig, state.holidays, state.shift, state.overrides, state.sundayJob]);
  const breakdown = !current && snapshot ? snapshot.breakdown : liveBreakdown;
  const summary = useMemo(() => summarizeMonth(state, key), [state, key]);
  const attendancePercent = summary.workingDaysInMonth ? Math.round(((summary.presentDays + summary.halfDays * 0.5) / summary.workingDaysInMonth) * 100) : 0;

  return (
    <div className="space-y-4 pb-3">
      <div className="flex items-end justify-between gap-3"><div><p className="eyebrow">Payroll</p><h1 className="text-3xl">Salary</h1><p className="mt-1 text-sm text-muted-foreground">{monthLabel(month)} · {current ? "live projection" : snapshot ? "saved history" : "calculated from stored attendance"}</p></div><WalletCards className="size-6 text-muted-foreground" /></div>
      <div className="flex items-center justify-between"><Button size="icon" variant="outline" onClick={() => setMonth(startOfMonthKey(addDaysKey(month, -1)))}><ChevronLeft className="size-4" /></Button><span className="font-medium">{monthLabel(month)}</span><Button size="icon" variant="outline" onClick={() => setMonth(startOfMonthKey(addDaysKey(month, 32)))}><ChevronRight className="size-4" /></Button></div>

      <Card className="salary-hero"><CardContent className="space-y-3 py-6"><div><p className="eyebrow">{current ? "Estimated net salary so far" : "Net salary"}</p><p className="salary-number">{inr(breakdown.netSalary)}</p></div><div className="flex flex-wrap gap-2"><Badge variant="secondary">Gross {inr(breakdown.grossEarnings)}</Badge><Badge variant="secondary">Deductions −{inr(breakdown.totalDeductions)}</Badge><Badge variant="secondary">{summary.presentDays} full · {summary.halfDays} half</Badge></div><p className="text-xs text-muted-foreground">Daily earnings remain intact. EPF, ESI, canteen, LWF and other deductions are calculated separately at the monthly level and update automatically as attendance changes.</p></CardContent></Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Basic earned" value={inr(breakdown.earnedBasic)} /><Metric label="OT earnings" value={inr(breakdown.otEarnings)} /><Metric label="OT hours" value={formatDuration(summary.overtimeMinutesTotal)} /><Metric label="Attendance" value={`${attendancePercent}%`} /></div>

      <Card><CardContent className="space-y-2"><SectionTitle>Earnings</SectionTitle><Row label="Full working days" value={String(summary.presentDays)} /><Row label="Half days" value={String(summary.halfDays)} /><Row label="Paid holidays" value={String(summary.paidHolidays)} /><Row label="Paid leave" value={String(summary.paidLeaveDays)} /><Row label="Weekly offs" value={`${summary.weeklyOffDays} · ${summary.paidWeeklyOffDays ?? 0} paid`} /><Row label="Overtime" value={`${formatDuration(summary.overtimeMinutesTotal)} · ${inr(breakdown.otEarnings)}`} /><div className="border-t border-border pt-2"><Row label="Gross earnings" value={inr(breakdown.grossEarnings)} strong /></div></CardContent></Card>

      <Card><CardContent className="space-y-2"><SectionTitle>Deductions</SectionTitle><p className="mb-2 text-xs text-muted-foreground">These are monthly deductions, not deductions from each daily attendance earning.</p>{breakdown.deductions.map((d) => <div key={d.id}><Row label={d.enabled ? d.name : `${d.name} · disabled`} value={d.enabled ? `− ${inr(d.amount)}` : "—"} /><p className="text-[11px] text-muted-foreground">{d.explanation}</p></div>)}<div className="border-t border-border pt-2"><Row label="Total deductions" value={`− ${inr(breakdown.totalDeductions)}`} strong /></div></CardContent></Card>

      <Card><CardContent className="space-y-2"><SectionTitle>Salary rule snapshot</SectionTitle><p className="text-sm text-muted-foreground">₹{state.salaryConfig.dailyBasicRate}/day · {state.salaryConfig.standardWorkHoursPerDay}h standard · max {state.salaryConfig.otHoursAllowedPerDay}h OT/day · OT ₹{resolveOtHourlyRate(state.salaryConfig).toFixed(2)}/h · Weekly offs {state.salaryConfig.weeklyOffPaid ? "paid" : "unpaid"} · EPF {state.salaryConfig.epf.amount}% on {state.salaryConfig.epf.base} · ESI {state.salaryConfig.esi.amount}% on {state.salaryConfig.esi.base}</p><Button variant="outline" onClick={() => { state.saveSalarySnapshot(key); toast(`Saved ${monthLabel(month)} salary history`); }}>Save historical snapshot</Button>{snapshot && <p className="text-xs text-muted-foreground">History saved {new Date(snapshot.savedAt).toLocaleString("en-IN")}. Future setting changes won't rewrite this snapshot.</p>}</CardContent></Card>

      <Card><CardContent><SectionTitle>Attendance summary</SectionTitle><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Calendar days" value={String(new Date(Number(key.slice(0,4)), Number(key.slice(5,7)), 0).getDate())} /><Metric label="Working days" value={String(summary.workingDaysInMonth)} /><Metric label="Absent" value={String(summary.absentDays)} /><Metric label="Late / OT" value={`${state.attendanceRecords.filter((r) => r.date.startsWith(key) && r.computed.statusTags.includes("late")).length} / ${formatDuration(summary.overtimeMinutesTotal)}`} /></div></CardContent></Card>

      <details className="rounded-2xl border border-border bg-muted/30 p-4"><summary className="cursor-pointer text-sm font-medium">Calculation trail</summary><div className="mt-3 space-y-1">{breakdown.calcTrail.map((line, i) => <p key={i} className="text-xs text-muted-foreground">{i + 1}. {line}</p>)}</div></details>
    </div>
  );
}
function SectionTitle({ children }: { children: ReactNode }) { return <h2 className="font-display text-lg">{children}</h2>; }
function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) { return <div className={`flex items-center justify-between gap-3 py-1.5 text-sm ${strong ? "font-semibold" : ""}`}><span className={strong ? "" : "text-muted-foreground"}>{label}</span><span className="tabular-nums">{value}</span></div>; }
function Metric({ label, value }: { label: string; value: string }) { return <div className="metric-card"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 font-display text-xl tabular-nums">{value}</p></div>; }
