import { useState } from "react";
import { LockKeyhole, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { computeDailyEarning } from "@/lib/shiftlife/salary-engine";
import { applyOverrides, computeAttendance, suggestPunchTimesForStatus } from "@/lib/shiftlife/attendance-engine";
import { makeShiftRule } from "@/lib/shiftlife/shift-rules";
import { useAppStore } from "@/lib/shiftlife/store";
import { formatDateLong, formatDuration } from "@/lib/shiftlife/time";
import type { attendanceDaysForMonth } from "@/lib/shiftlife/attendance-selectors";
import type { AttendanceStatusTag } from "@/lib/shiftlife/attendance-types";
import type { ShiftCode } from "@/lib/shiftlife/types";

export type AttendanceDay = ReturnType<typeof attendanceDaysForMonth>[number];

export const STATUS_META: Record<AttendanceStatusTag, { label: string; tone: string }> = {
  present: { label: "Present", tone: "success" },
  "half-day": { label: "Half Day", tone: "warning" },
  absent: { label: "Absent", tone: "danger" },
  late: { label: "Late", tone: "warning" },
  "on-leave": { label: "Leave", tone: "info" },
  holiday: { label: "Holiday", tone: "holiday" },
  "weekly-off": { label: "Weekly Off", tone: "off" },
  overtime: { label: "OT", tone: "success" },
  "missing-punch": { label: "Missing Punch", tone: "danger" },
  incomplete: { label: "Incomplete", tone: "danger" },
  "manually-adjusted": { label: "Manual", tone: "manual" },
};

export function StatusBadges({ tags }: { tags: AttendanceStatusTag[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <Badge key={tag} variant="secondary" className={`status-${STATUS_META[tag].tone} border-0`}>{STATUS_META[tag].label}</Badge>
      ))}
    </div>
  );
}

export function shiftLabel(code: ShiftCode | "SUNDAY" | null | undefined, fallback?: string) {
  if (code === "SUNDAY") return "Sunday job";
  if (code) return `${code} shift`;
  return fallback ?? "Auto";
}

export function workBreakdown(workedMinutes: number, overtimeMinutes: number, standardWorkMinutes = 480): string {
  const total = Math.max(0, workedMinutes);
  const regular = Math.min(total, Math.max(0, standardWorkMinutes));
  const extra = Math.max(0, total - regular);
  if (overtimeMinutes > 0) {
    const beyondPayableOt = Math.max(0, extra - overtimeMinutes);
    return `${formatDuration(regular)} regular + ${formatDuration(overtimeMinutes)} OT · ${formatDuration(total)} total${beyondPayableOt ? ` · ${formatDuration(beyondPayableOt)} beyond OT cap` : ""}`;
  }
  if (extra > 0) return `${formatDuration(regular)} regular · ${formatDuration(extra)} late punch-out (no OT) · ${formatDuration(total)} total`;
  return `${formatDuration(regular)} regular`;
}

export function AttendanceDetailDialog({ day, canEdit, onClose }: { day: AttendanceDay; canEdit: boolean; onClose: () => void }) {
  const state = useAppStore();
  const r = day.record;
  const predictedCode = day.predictedShift.sundayJob ? "SUNDAY" : day.predictedShift.code;
  const [shift, setShift] = useState<"AUTO" | ShiftCode | "SUNDAY">(r?.shiftCode && r.shiftCode !== predictedCode ? r.shiftCode : "AUTO");
  const [punchIn, setPunchIn] = useState(r?.punchIn ?? "");
  const [punchOut, setPunchOut] = useState(r?.punchOut ?? "");
  const [leave, setLeave] = useState(r?.isLeave ?? false);
  const [leavePaid, setLeavePaid] = useState(r?.leavePaid ?? true);
  const [notes, setNotes] = useState(r?.notes ?? "");
  const [reason, setReason] = useState("");
  // Manual fields start from the record's real OVERRIDES (empty = automatic).
  // They are never pre-filled from computed numbers: that is exactly how stale
  // values used to overwrite fresh punches and make OT vanish from salary.
  const initialStatus = r?.overrides?.statusTags ?? [];
  const initialWorked = r?.overrides?.workedMinutes !== undefined ? String(r.overrides.workedMinutes) : "";
  const initialOt = r?.overrides?.overtimeMinutes !== undefined ? String(r.overrides.overtimeMinutes) : "";
  const [status, setStatus] = useState<AttendanceStatusTag[]>(initialStatus);
  const [statusTouched, setStatusTouched] = useState(false);
  const [worked, setWorked] = useState(initialWorked);
  const [ot, setOt] = useState(initialOt);
  const [earning, setEarning] = useState(r?.dailyEarningOverride !== undefined ? String(r.dailyEarningOverride) : "");

  const autoTags = r?.computed.statusTags.filter((x) => x !== "manually-adjusted") ?? (day.holiday ? ["holiday"] : day.weeklyOff ? ["weekly-off"] : []);
  const selectedCode = shift === "AUTO" ? (day.predictedShift.sundayJob ? "SUNDAY" : day.predictedShift.code) : shift;
  const selectedRule = selectedCode === "SUNDAY"
    ? makeShiftRule("SUNDAY", state.sundayJob.title || "Sunday job", state.sundayJob.start, state.sundayJob.end, false, { maxOvertimeMinutes: state.shiftRules[0]?.maxOvertimeMinutes ?? 120, standardWorkMinutes: state.shiftRules[0]?.standardWorkMinutes ?? 480, gracePeriodMinutes: state.shiftRules[0]?.gracePeriodMinutes ?? 5, halfDayAfterMinutes: state.shiftRules[0]?.halfDayAfterMinutes ?? 5 })
    : state.shiftRules.find((rule) => rule.code === selectedCode) ?? state.shiftRules[0]!;

  const applyQuickStatus = (tag: AttendanceStatusTag) => {
    const pair = suggestPunchTimesForStatus(tag, selectedRule);
    setPunchIn(pair.punchIn ?? "");
    setPunchOut(pair.punchOut ?? "");
    setLeave(tag === "on-leave");
    setStatusTouched(true);
    // Present / Late / OT are decided by the punches themselves — no override needed.
    // Half Day and Absent are real decisions, so those are stored as explicit overrides.
    setStatus(tag === "half-day" ? ["half-day"] : tag === "absent" ? ["absent"] : []);
  };

  const toggleStatus = (tag: AttendanceStatusTag) => {
    setStatusTouched(true);
    if (status.includes(tag)) { setStatus((cur) => cur.filter((x) => x !== tag)); return; }
    if (tag === "holiday" || tag === "missing-punch" || tag === "incomplete") { setStatus((cur) => [...cur, tag]); return; }
    applyQuickStatus(tag);
  };

  const punchesChanged = (punchIn || null) !== (r?.punchIn ?? null) || (punchOut || null) !== (r?.punchOut ?? null);
  const workedChanged = worked !== initialWorked;
  const otChanged = ot !== initialOt;
  // Same rule the store applies: new punches invalidate old minute overrides unless retyped.
  const effectiveWorked = workedChanged ? (worked === "" ? undefined : Math.max(0, Number(worked))) : punchesChanged ? undefined : r?.overrides?.workedMinutes;
  const effectiveOt = otChanged ? (ot === "" ? undefined : Math.max(0, Number(ot))) : punchesChanged ? undefined : r?.overrides?.overtimeMinutes;
  const effectiveStatus = statusTouched ? (status.length ? status : undefined) : (r?.overrides?.statusTags?.length ? r.overrides.statusTags : undefined);

  const automaticPreview = computeAttendance({
    date: day.date,
    shiftRuleId: selectedRule.id,
    punchIn: punchIn || null,
    punchOut: punchOut || null,
    isHoliday: Boolean(day.holiday),
    holidayPaid: Boolean(day.holiday?.paid),
    holidayName: day.holiday?.name,
    isWeeklyOff: day.weeklyOff && !day.predictedShift.sundayJob,
    isLeave: leave,
    leavePaid,
  }, selectedRule);
  const preview = applyOverrides(automaticPreview, { statusTags: effectiveStatus, workedMinutes: effectiveWorked, overtimeMinutes: effectiveOt }, { leavePaid, holidayPaid: Boolean(day.holiday?.paid) });

  return (
    <DialogContent title={formatDateLong(day.date)} className="max-h-[88dvh] overflow-y-auto">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{r?.isManuallyAdjusted ? "Manually Adjusted" : "Automatically Calculated"}</Badge>
          <Badge variant="outline">{shiftLabel(r?.shiftCode ?? day.predictedShift.code, day.predictedShift.label)}</Badge>
          {day.holiday && <Badge variant="secondary">{day.holiday.name}</Badge>}
        </div>

        {!canEdit ? (
          <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
            <div className="flex items-center gap-2 font-medium"><LockKeyhole className="size-4" /> Weekly off is locked</div>
            <p className="mt-1 text-muted-foreground">This date is automatically treated as an off day. Enable a Sunday job or change the weekly-off rule in Settings if this should be worked.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Shift</Label><Select value={shift} onValueChange={(v) => setShift(v as typeof shift)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="AUTO">Auto predicted · {shiftLabel(day.predictedShift.code, day.predictedShift.label)}</SelectItem><SelectItem value="A">A · 06:00–14:00</SelectItem><SelectItem value="B">B · 14:00–22:00</SelectItem><SelectItem value="C">C · 22:00–06:00</SelectItem>{day.predictedShift.sundayJob && <SelectItem value="SUNDAY">Sunday job · {state.sundayJob.start}–{state.sundayJob.end}</SelectItem>}</SelectContent></Select></div>
              <div><Label>Status mode</Label><Button className="mt-1 w-full" variant={status.length === 0 ? "default" : "outline"} onClick={() => { setStatus([]); setStatusTouched(true); }}>Automatic</Button></div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div><Label>Punch in</Label><Input type="time" value={punchIn} onChange={(e) => setPunchIn(e.target.value)} /></div>
              <div><Label>Punch out</Label><Input type="time" value={punchOut} onChange={(e) => setPunchOut(e.target.value)} /></div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between"><span className="text-sm font-medium">Leave</span><Switch checked={leave} onCheckedChange={setLeave} /></div>
              {leave && <div className="mt-3 flex items-center justify-between"><span className="text-sm">Paid leave</span><Switch checked={leavePaid} onCheckedChange={setLeavePaid} /></div>}
            </div>

            <div>
              <div className="flex items-center justify-between gap-3"><Label>Attendance mode</Label><Button size="sm" variant={status.length === 0 ? "default" : "outline"} onClick={() => { setStatus([]); setStatusTouched(true); setLeave(false); }}>Automatic</Button></div>
              <div className="mt-2 rounded-xl border border-border bg-muted/20 p-3">
                <p className="text-xs font-medium">Quick status — times are filled automatically</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(["present", "half-day", "late", "overtime", "on-leave", "absent"] as AttendanceStatusTag[]).map((tag) => <Button key={tag} size="sm" variant={(effectiveStatus ?? preview.statusTags).includes(tag) ? "default" : "outline"} onClick={() => applyQuickStatus(tag)}>{STATUS_META[tag].label}</Button>)}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">Present → shift start/end · Half Day → half shift · Late → after grace · OT → shift end + configured maximum OT. You can edit both times afterwards.</p>
              </div>
            </div>

            <div>
              <Label>Advanced status tags <span className="text-muted-foreground">(optional)</span></Label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["present", "half-day", "absent", "late", "on-leave", "holiday", "overtime", "missing-punch", "incomplete"] as AttendanceStatusTag[]).map((tag) => <Button key={tag} size="sm" variant={status.includes(tag) ? "default" : "outline"} onClick={() => toggleStatus(tag)}>{STATUS_META[tag].label}</Button>)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Normally leave this automatic. Manual tags are only for corrections/exceptions.</p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div><Label>Worked min <span className="text-muted-foreground">override</span></Label><Input type="number" min="0" placeholder={`auto ${automaticPreview.workedMinutes}`} value={worked} onChange={(e) => setWorked(e.target.value)} /></div>
              <div><Label>OT min <span className="text-muted-foreground">override</span></Label><Input type="number" min="0" placeholder={`auto ${automaticPreview.overtimeMinutes}`} value={ot} onChange={(e) => setOt(e.target.value)} /></div>
              <div><Label>Daily earning <span className="text-muted-foreground">override</span></Label><Input type="number" min="0" step="0.01" placeholder="auto" value={earning} onChange={(e) => setEarning(e.target.value)} /></div>
            </div>

            <div><Label>Notes <span className="text-muted-foreground">(optional)</span></Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note" /></div>
            <div><Label>Correction reason <span className="text-muted-foreground">(optional)</span></Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. punch machine was offline" /></div>

            <div className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Calculation preview</p>
              <p className="mt-1">{effectiveStatus ? `Manual: ${effectiveStatus.map((x) => STATUS_META[x].label).join(" · ")}` : `Auto: ${preview.statusTags.map((x) => STATUS_META[x].label).join(" · ")}`}</p>
              <p className="mt-1">{workBreakdown(preview.workedMinutes, preview.overtimeMinutes)} · {preview.paidDayFraction === 1 ? "Full pay" : preview.paidDayFraction === 0.5 ? "Half pay" : "No daily basic pay"} · ₹{earning !== "" ? Number(earning || 0).toFixed(2) : computeDailyEarning(day.date, preview, state.salaryConfig, selectedCode === "SUNDAY" ? state.sundayJob.payInr : undefined).totalEarning.toFixed(2)}</p>
              {r && <p className="mt-1">Current: {workBreakdown(r.computed.workedMinutes, r.computed.overtimeMinutes)} · ₹{(r.dailyEarningOverride ?? computeDailyEarning(day.date, r.computed, state.salaryConfig, r.shiftCode === "SUNDAY" ? state.sundayJob.payInr : undefined).totalEarning).toFixed(2)}</p>}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
              <Button className="flex-1" onClick={() => {
                const validHm = (value: string) => !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
                if (!validHm(punchIn) || !validHm(punchOut)) return toast("Use valid 24-hour punch times");
                state.saveAttendance(day.date, {
                  shiftCode: shift === "AUTO" ? null : shift,
                  punchIn: punchIn || null,
                  punchOut: punchOut || null,
                  isLeave: leave,
                  leavePaid,
                  notes,
                  // undefined = untouched, null = back to automatic, value = explicit override
                  statusOverride: statusTouched ? (status.length ? status : null) : undefined,
                  workedMinutesOverride: workedChanged ? (worked === "" ? null : Math.max(0, Number(worked))) : undefined,
                  overtimeMinutesOverride: otChanged ? (ot === "" ? null : Math.max(0, Number(ot))) : undefined,
                  dailyEarningOverride: earning === "" ? null : Math.max(0, Number(earning)),
                }, reason.trim() || "Manual attendance edit");
                toast("Attendance saved");
                onClose();
              }}>Save changes</Button>
            </div>

            {r && <div className="flex gap-2 border-t border-border pt-3">
              <Button variant="ghost" className="flex-1" onClick={() => { state.clearAttendanceAdjustment(r.id); toast("Reverted to automatic calculation"); onClose(); }}>Revert automatic</Button>
              <Button variant="ghost" className="text-destructive hover:bg-destructive/10" onClick={() => { state.removeAttendanceRecord(r.id); toast("Attendance record deleted"); onClose(); }}><Trash2 className="mr-1.5 size-4" />Delete</Button>
            </div>}
          </>
        )}
      </div>
    </DialogContent>
  );
}
