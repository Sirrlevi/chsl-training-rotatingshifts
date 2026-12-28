import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { attemptsCsv, backupJson, downloadBlob, parseBackup, tasksCsv } from "@/lib/shiftlife/export";
import { ensureNotificationPermission } from "@/lib/shiftlife/notifications";
import { isNativeApp } from "@/lib/shiftlife/native";
import {
  checkForUpdate,
  currentVersion,
  installDownloadedUpdate,
  startUpdateDownload,
  updateDownloadState,
  type ReleaseInfo,
} from "@/lib/shiftlife/updater";
import { useAppStore } from "@/lib/shiftlife/store";
import type { ShiftCode } from "@/lib/shiftlife/types";
import type { ConfigurableDeduction } from "@/lib/shiftlife/attendance-types";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

function SettingsPage() {
  const state = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [seq, setSeq] = useState(state.shift.sequence.join(""));
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Settings</h1>
      <Card>
        <CardContent className="space-y-3">
          <Label>Theme</Label>
          <div className="flex gap-2">
            <Button size="sm" variant={state.settings.theme === "dark" ? "default" : "outline"} onClick={() => state.setTheme("dark")}>
              Dark
            </Button>
            <Button size="sm" variant={state.settings.theme === "light" ? "default" : "outline"} onClick={() => state.setTheme("light")}>
              Light
            </Button>
          </div>
          <Label>Display name</Label>
          <Input
            defaultValue={state.settings.name}
            onBlur={(e) => state.patchSettings({ name: e.target.value })}
          />
          <Label>Language for UI labels</Label>
          <div className="flex gap-2">
            {(["en", "hi", "both"] as const).map((l) => (
              <Button key={l} size="sm" variant={state.settings.language === l ? "default" : "outline"} onClick={() => state.patchSettings({ language: l })}>
                {l}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          <h2 className="font-display text-xl">Shift cycle</h2>
          <Label>Cycle start date</Label>
          <Input
            type="date"
            defaultValue={state.shift.cycleStart}
            onBlur={(e) => state.patchShift({ cycleStart: e.target.value })}
          />
          <Label>Sequence (letters A/B/C)</Label>
          <Input value={seq} onChange={(e) => setSeq(e.target.value.toUpperCase())} />
          <Button
            size="sm"
            onClick={() => {
              const letters = seq.split("").filter((c): c is ShiftCode => c === "A" || c === "B" || c === "C");
              if (letters.length < 2) {
                toast("Need at least two shift letters");
                return;
              }
              state.patchShift({ sequence: letters });
              toast("Sequence saved. Underlying pattern only changes when you say so.");
            }}
          >
            Save sequence
          </Button>
          <div className="grid grid-cols-2 gap-2">
            {(["A", "B", "C"] as ShiftCode[]).map((code) => (
              <div key={code} className="col-span-2 grid grid-cols-2 gap-2">
                <Label>{code} start</Label>
                <Input
                  type="time"
                  defaultValue={state.shift.hours[code].start}
                  onBlur={(e) =>
                    state.patchShift({
                      hours: {
                        ...state.shift.hours,
                        [code]: { ...state.shift.hours[code], start: e.target.value, overnight: code === "C" },
                      },
                    })
                  }
                />
                <Label>{code} end</Label>
                <Input
                  type="time"
                  defaultValue={state.shift.hours[code].end}
                  onBlur={(e) =>
                    state.patchShift({
                      hours: {
                        ...state.shift.hours,
                        [code]: { ...state.shift.hours[code], end: e.target.value, overnight: code === "C" },
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm">Skip Sunday in factory cycle</span>
            <Switch
              checked={state.shift.skipWeekdays.includes(0)}
              onCheckedChange={(v) => state.patchShift({ skipWeekdays: v ? [0] : [] })}
            />
          </div>
          <Label>Timezone</Label>
          <Input defaultValue={state.shift.timezone} onBlur={(e) => state.patchShift({ timezone: e.target.value || "Asia/Kolkata" })} />
          <Label>Commute minutes</Label>
          <Input type="number" defaultValue={state.shift.commuteMinutes} onBlur={(e) => state.patchShift({ commuteMinutes: Number(e.target.value) || 0 })} />
          <Label>Get-ready minutes</Label>
          <Input type="number" defaultValue={state.shift.prepMinutes} onBlur={(e) => state.patchShift({ prepMinutes: Number(e.target.value) || 0 })} />
          <Label>Buffer minutes</Label>
          <Input type="number" defaultValue={state.shift.bufferMinutes} onBlur={(e) => state.patchShift({ bufferMinutes: Number(e.target.value) || 0 })} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          <h2 className="font-display text-xl">Sunday job</h2>
          <div className="flex items-center justify-between">
            <span className="text-sm">Enabled</span>
            <Switch checked={state.sundayJob.enabled} onCheckedChange={(v) => state.patchSunday({ enabled: v })} />
          </div>
          <Input defaultValue={state.sundayJob.title} onBlur={(e) => state.patchSunday({ title: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input type="time" defaultValue={state.sundayJob.start} onBlur={(e) => state.patchSunday({ start: e.target.value })} />
            <Input type="time" defaultValue={state.sundayJob.end} onBlur={(e) => state.patchSunday({ end: e.target.value })} />
          </div>
          <Input type="number" defaultValue={state.sundayJob.payInr} onBlur={(e) => state.patchSunday({ payInr: Number(e.target.value) || 0 })} />
        </CardContent>
      </Card>
      <AttendanceRuleCard />
      <SalaryConfigCard />
      <Card>
        <CardContent className="space-y-3">
          <h2 className="font-display text-xl">Study load</h2>
          <Label>Daily minutes (normal energy)</Label>
          <Input
            type="number"
            defaultValue={state.settings.studyGoals.dailyMinutes}
            onBlur={(e) =>
              state.patchSettings({
                studyGoals: { ...state.settings.studyGoals, dailyMinutes: Number(e.target.value) || 0 },
              })
            }
          />
          <Label>Minimum-day minutes</Label>
          <Input
            type="number"
            defaultValue={state.settings.studyGoals.minDayMinutes}
            onBlur={(e) =>
              state.patchSettings({
                studyGoals: { ...state.settings.studyGoals, minDayMinutes: Number(e.target.value) || 0 },
              })
            }
          />
          <Label>Revision intervals (days, comma)</Label>
          <Input
            defaultValue={state.settings.studyGoals.revisionIntervals.join(",")}
            onBlur={(e) =>
              state.patchSettings({
                studyGoals: {
                  ...state.settings.studyGoals,
                  revisionIntervals: e.target.value.split(",").map((x) => Number(x.trim())).filter(Boolean),
                },
              })
            }
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          <h2 className="font-display text-xl">Reminders</h2>
          <p className="text-xs text-muted-foreground">
            {isNativeApp()
              ? "Reminders are scheduled on your phone for the next 7 days and refreshed every time you open the app. If your phone delays them, set ShiftLife to “Unrestricted” in the battery settings. Exact delivery is not guaranteed."
              : "Browser notifications fire while this app is open. Phones may delay or drop them when the tab is backgrounded or battery restrictions apply. This is not a guarantee of exact delivery."}
          </p>
          <Button
            variant="outline"
            onClick={async () => {
              const p = await ensureNotificationPermission();
              toast(p === "granted" ? "Notifications allowed" : p === "denied" ? "Permission denied — reminders stay in-app" : "Not supported here");
            }}
          >
            Request notification permission
          </Button>
          {(
            [
              ["enabled", "All reminders"],
              ["study", "Study"],
              ["typing", "Typing"],
              ["workout", "Workout"],
              ["shiftStart", "Shift start"],
              ["sleepWindDown", "Sleep wind-down"],
              ["revision", "Revision"],
              ["deadlines", "Deadlines you entered"],
              ["missingPunch", "Missing punch-out"],
              ["overtimeAlert", "Overtime detected"],
              ["salarySummary", "Month-end salary summary"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between">
              <span className="text-sm">{label}</span>
              <Switch
                checked={state.settings.reminders[key]}
                onCheckedChange={(v) =>
                  state.patchSettings({ reminders: { ...state.settings.reminders, [key]: v } })
                }
              />
            </div>
          ))}
        </CardContent>
      </Card>
      <AppUpdatesCard />
      <Card>
        <CardContent className="space-y-2">
          <h2 className="font-display text-xl">Data</h2>
          <p className="text-xs text-muted-foreground">Everything stays on this device unless you export it.</p>
          <Button variant="outline" className="w-full" onClick={() => downloadBlob("shiftlife-backup.json", "application/json", backupJson(state))}>
            Export backup JSON
          </Button>
          <Button variant="outline" className="w-full" onClick={() => downloadBlob("shiftlife-tasks.csv", "text/csv", tasksCsv(state))}>
            Export tasks CSV
          </Button>
          <Button variant="outline" className="w-full" onClick={() => downloadBlob("shiftlife-attempts.csv", "text/csv", attemptsCsv(state))}>
            Export study attempts CSV
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json,text/plain,*/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // allow re-picking the same file after a failed restore
              if (!file) return;
              try {
                const text = await file.text();
                const parsed = parseBackup(text);
                if (!confirm("Replace local ShiftLife data with this backup?")) return;
                state.replaceState(parsed);
                toast("Restored");
              } catch (err) {
                toast(err instanceof Error ? err.message : "Could not restore");
              }
            }}
          />
          <Button variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
            Restore backup
          </Button>
          <Button variant="outline" className="w-full" onClick={() => { const n = state.recalculateAllAttendance(); toast(`Recalculated ${n} attendance record(s) — salary updated`); }}>
            Recalculate attendance & salary
          </Button>
          <p className="text-[11px] text-muted-foreground">Rebuilds every day from its punches and your current rules. Safe: manual overrides, notes and history are kept.</p>
          {!confirmReset ? (
            <Button variant="destructive" className="w-full" onClick={() => setConfirmReset(true)}>
              Reset schedule settings
            </Button>
          ) : (
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => {
                state.resetScheduleSettings();
                setConfirmReset(false);
                toast("Schedule reset. Study history kept.");
              }}
            >
              Confirm reset (keeps study history)
            </Button>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <h2 className="font-display text-xl text-foreground">How to use</h2>
          <p>1. Home shows today’s shift. Rebuild plan after you change energy or roster.</p>
          <p>2. Study → pick a subject → open a lesson → Practice. Status is never auto-completed.</p>
          <p>3. Typing: choose language and minutes, then Start. Results are practice scores.</p>
          <p>4. Fitness: pick a template around your energy. Skip if sick.</p>
          <p>5. Calendar: override one day or reset the future cycle — you choose which.</p>
          <p>6. Install: in the browser menu, Add to Home Screen. This is the web app; it is not a Play Store APK.</p>
        </CardContent>
      </Card>
    </div>
  );
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function numberValue(value: string, fallback = 0, min = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, n) : fallback;
}

function ShiftRuleEditor({ rule }: { rule: ReturnType<typeof useAppStore.getState>["shiftRules"][number] }) {
  const state = useAppStore();
  const patch = (p: Partial<typeof rule>) => state.updateShiftRule(rule.id, p);
  const code = rule.code ?? "A";
  return (
    <div className={`rounded-2xl border p-4 ${state.activeShiftRuleId === rule.id ? "border-foreground/25 bg-muted/30" : "border-border"}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div><p className="eyebrow">{code === "SUNDAY" ? "Sunday" : "Factory"}</p><h3 className="font-display text-xl">{rule.name}</h3></div>
        <Button size="sm" variant={state.activeShiftRuleId === rule.id ? "default" : "outline"} onClick={() => state.setActiveShiftRule(rule.id)}>{state.activeShiftRuleId === rule.id ? "Default" : "Use as default"}</Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><Label>Start</Label><Input type="time" value={rule.shiftStart} onChange={(e) => patch({ shiftStart: e.target.value })} /></div>
        <div><Label>End</Label><Input type="time" value={rule.shiftEnd} onChange={(e) => patch({ shiftEnd: e.target.value })} /></div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div><Label>Grace · min</Label><Input type="number" min="0" value={rule.gracePeriodMinutes} onChange={(e) => patch({ gracePeriodMinutes: numberValue(e.target.value, rule.gracePeriodMinutes) })} /></div>
        <div><Label>Half day after · min</Label><Input type="number" min="0" value={rule.halfDayAfterMinutes} onChange={(e) => patch({ halfDayAfterMinutes: numberValue(e.target.value, rule.halfDayAfterMinutes) })} /></div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div><Label>Punch-out window start</Label><Input type="time" value={rule.punchOutWindowStart} onChange={(e) => patch({ punchOutWindowStart: e.target.value })} /></div>
        <div><Label>Punch-out window end</Label><Input type="time" value={rule.punchOutWindowEnd} onChange={(e) => patch({ punchOutWindowEnd: e.target.value })} /></div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border bg-muted/30 p-3">
          <Label>Overtime block</Label>
          <p className="mt-1 text-sm font-medium">Fixed 2 hours</p>
          <p className="mt-1 text-xs text-muted-foreground">Partial OT is never paid. Punching out 10–60 minutes late does not create OT.</p>
        </div>
        <div><Label>Standard · min</Label><Input type="number" min="0" value={rule.standardWorkMinutes} onChange={(e) => patch({ standardWorkMinutes: numberValue(e.target.value, rule.standardWorkMinutes) })} /></div>
      </div>
      <div className="mt-3"><Label>Weekly offs for this rule</Label><div className="mt-2 flex flex-wrap gap-1.5">{WEEKDAY_LABELS.map((label, idx) => { const active = rule.weeklyOffWeekdays.includes(idx); return <Button key={label} size="sm" variant={active ? "default" : "outline"} onClick={() => patch({ weeklyOffWeekdays: active ? rule.weeklyOffWeekdays.filter((d) => d !== idx) : [...rule.weeklyOffWeekdays, idx].sort() })}>{label}</Button>; })}</div></div>
    </div>
  );
}

function DeductionRow({ deduction, onChange, onRemove, removable }: { deduction: ConfigurableDeduction; onChange: (patch: Partial<ConfigurableDeduction>) => void; onRemove?: () => void; removable?: boolean }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between gap-2"><Input className="max-w-[12rem]" value={deduction.name} onChange={(e) => onChange({ name: e.target.value })} /><div className="flex items-center gap-2">{removable && <Button size="sm" variant="ghost" className="text-destructive" onClick={onRemove}>Remove</Button>}<Switch checked={deduction.enabled} onCheckedChange={(v) => onChange({ enabled: v })} /></div></div>
      <div className="mt-3 grid grid-cols-[auto_auto_1fr] gap-2"><Button size="sm" variant={deduction.mode === "percent" ? "default" : "outline"} onClick={() => onChange({ mode: "percent" })}>%</Button><Button size="sm" variant={deduction.mode === "fixed" ? "default" : "outline"} onClick={() => onChange({ mode: "fixed" })}>₹ fixed</Button><Input type="number" min="0" step="0.01" value={deduction.amount} onChange={(e) => onChange({ amount: numberValue(e.target.value, deduction.amount) })} /></div>
      {deduction.mode === "percent" && <div className="mt-2 flex flex-wrap gap-1.5">{(["basic", "gross", "custom"] as const).map((base) => <Button key={base} size="sm" variant={deduction.base === base ? "default" : "outline"} onClick={() => onChange({ base })}>{base === "basic" ? "Earned basic" : base === "gross" ? "Gross" : "Custom base"}</Button>)}</div>}
      {deduction.base === "custom" && <div className="mt-2"><Label>Custom calculation base (₹)</Label><Input type="number" min="0" value={deduction.customBaseAmount ?? 0} onChange={(e) => onChange({ customBaseAmount: numberValue(e.target.value) })} /></div>}
    </div>
  );
}

function SalaryConfigCard() {
  const state = useAppStore();
  const s = state.salaryConfig;
  const patch = state.patchSalaryConfig;
  const updateOther = (id: string, value: Partial<ConfigurableDeduction>) => patch({ otherDeductions: s.otherDeductions.map((d) => d.id === id ? { ...d, ...value } : d) });
  return (
    <Card>
      <CardContent className="space-y-3">
        <div><p className="eyebrow">Payroll rules</p><h2 className="font-display text-xl">Salary & deductions</h2><p className="mt-1 text-xs text-muted-foreground">These values are the single source of truth for salary projection. Changing them never rewrites saved salary-history snapshots.</p></div>
        <div className="grid grid-cols-2 gap-2"><div><Label>Daily basic · ₹</Label><Input type="number" min="0" step="0.01" value={s.dailyBasicRate} onChange={(e) => patch({ dailyBasicRate: numberValue(e.target.value, s.dailyBasicRate) })} /></div><div><Label>Monthly basic · ₹</Label><Input type="number" min="0" step="0.01" value={s.monthlyBasicSalary} onChange={(e) => patch({ monthlyBasicSalary: numberValue(e.target.value, s.monthlyBasicSalary) })} /></div><div><Label>Working days / month</Label><Input type="number" min="1" value={s.standardWorkingDaysPerMonth} onChange={(e) => patch({ standardWorkingDaysPerMonth: numberValue(e.target.value, s.standardWorkingDaysPerMonth, 1) })} /></div><div><Label>Standard hours / day</Label><Input type="number" min="1" step="0.5" value={s.standardWorkHoursPerDay} onChange={(e) => patch({ standardWorkHoursPerDay: numberValue(e.target.value, s.standardWorkHoursPerDay, 1) })} /></div></div>
        <div className="rounded-2xl bg-muted/50 p-3"><p className="text-sm font-medium">Overtime</p><div className="mt-2 flex flex-wrap gap-1.5"><Button size="sm" variant={s.otRateMethod === "half-day-basic" ? "default" : "outline"} onClick={() => patch({ otRateMethod: "half-day-basic" })}>½ day basic / 2h</Button><Button size="sm" variant={s.otRateMethod === "fixed-hourly" ? "default" : "outline"} onClick={() => patch({ otRateMethod: "fixed-hourly" })}>Fixed hourly rate</Button></div><div className="mt-2 grid grid-cols-2 gap-2"><div><Label>OT hourly · ₹</Label><Input type="number" min="0" step="0.01" value={s.otHourlyRate} onChange={(e) => patch({ otHourlyRate: numberValue(e.target.value, s.otHourlyRate) })} /></div><div><Label>Maximum OT / day</Label><Input value="2 hours (fixed)" readOnly disabled /></div></div></div>
        <div className="rounded-2xl border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <div><p className="font-medium">Weekly-off pay</p><p className="text-xs text-muted-foreground">If enabled, every scheduled weekly off (including Sunday) earns one daily basic rate automatically, unless a holiday already occupies that date.</p></div>
            <Switch checked={s.weeklyOffPaid} onCheckedChange={(weeklyOffPaid) => patch({ weeklyOffPaid })} />
          </div>
        </div>
        <h3 className="pt-2 text-sm font-medium">Monthly deductions</h3>
        <DeductionRow deduction={s.epf} onChange={(p) => patch({ epf: { ...s.epf, ...p } })} />
        <DeductionRow deduction={s.esi} onChange={(p) => patch({ esi: { ...s.esi, ...p } })} />
        <DeductionRow deduction={s.canteen} onChange={(p) => patch({ canteen: { ...s.canteen, ...p } })} />
        <DeductionRow deduction={s.lwf} onChange={(p) => patch({ lwf: { ...s.lwf, ...p } })} />
        {s.otherDeductions.map((d) => <DeductionRow key={d.id} deduction={d} removable onRemove={() => patch({ otherDeductions: s.otherDeductions.filter((x) => x.id !== d.id) })} onChange={(p) => updateOther(d.id, p)} />)}
        <Button variant="outline" className="w-full" onClick={() => patch({ otherDeductions: [...s.otherDeductions, { id: `other_${Date.now()}`, name: "Other deduction", enabled: true, mode: "fixed", amount: 0, base: "custom" }] })}>+ Add other deduction</Button>
      </CardContent>
    </Card>
  );
}

function AttendanceRuleCard() {
  const state = useAppStore();
  const rules = state.shiftRules.filter((r) => r.code !== "SUNDAY");
  return (
    <Card>
      <CardContent className="space-y-4">
        <div><p className="eyebrow">Roster engine</p><h2 className="font-display text-xl">Shift rules</h2><p className="mt-1 text-xs text-muted-foreground">A/B/C are predicted automatically from the roster. Attendance can override a single date without changing the repeating cycle.</p></div>
        {rules.map((rule) => <ShiftRuleEditor key={rule.id} rule={rule} />)}
        <div className="rounded-2xl border border-border p-4"><div className="flex items-center justify-between"><div><p className="font-medium">Sunday job</p><p className="text-xs text-muted-foreground">Runs instead of the normal weekly-off lock when enabled.</p></div><Switch checked={state.sundayJob.enabled} onCheckedChange={(enabled) => state.patchSunday({ enabled })} /></div><div className="mt-3 grid grid-cols-2 gap-2"><div><Label>Start</Label><Input type="time" value={state.sundayJob.start} onChange={(e) => state.patchSunday({ start: e.target.value })} /></div><div><Label>End</Label><Input type="time" value={state.sundayJob.end} onChange={(e) => state.patchSunday({ end: e.target.value })} /></div></div><div className="mt-2"><Label>Pay · ₹</Label><Input type="number" min="0" value={state.sundayJob.payInr} onChange={(e) => state.patchSunday({ payInr: numberValue(e.target.value, state.sundayJob.payInr) })} /></div></div>
      </CardContent>
    </Card>
  );
}

function AppUpdatesCard() {
  const state = useAppStore();
  const prefs = state.settings.updates ?? { autoCheck: true, autoDownload: true, lastCheckedAt: "", lastNotifiedTag: "" };
  const [version, setVersion] = useState<{ versionCode: number; versionName: string } | null>(null);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    void currentVersion().then(setVersion);
    void updateDownloadState().then((s) => {
      if (s?.state === "successful") setDownloaded(true);
    });
  }, []);

  useEffect(() => {
    if (progress === null || downloaded) return;
    const id = window.setInterval(async () => {
      const s = await updateDownloadState();
      if (!s) return;
      setProgress(s.progress);
      if (s.state === "successful") {
        setDownloaded(true);
        setStatus("Update downloaded — tap Install update.");
      } else if (s.state === "failed" || s.state === "unknown") {
        setProgress(null);
        setStatus("Download failed — try again.");
      }
    }, 1200);
    return () => window.clearInterval(id);
  }, [progress !== null, downloaded]);

  const patch = (p: Partial<typeof prefs>) =>
    state.patchSettings({ updates: { ...state.settings.updates, ...p } });

  const check = async () => {
    setBusy(true);
    setStatus("Checking GitHub Releases…");
    const result = await checkForUpdate();
    patch({ lastCheckedAt: new Date().toISOString() });
    setBusy(false);
    if (result.status === "update") {
      setRelease(result.release);
      setDownloaded(false);
      setStatus(`Update available: ShiftLife 1.0.${result.release.versionCode}`);
      if (prefs.autoDownload && isNativeApp()) {
        try {
          await startUpdateDownload(result.release);
          setProgress(0);
          setStatus("Update found — downloading automatically…");
        } catch {
          setStatus("Update found, but auto-download failed. Tap Download update.");
        }
      }
    } else if (result.status === "latest") {
      setRelease(null);
      setStatus("You are on the latest version.");
    } else {
      setStatus(result.message);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="font-display text-xl">App updates</h2>
        <p className="text-xs text-muted-foreground">
          Current version: {version ? `${version.versionName} (build ${version.versionCode || "dev"})` : "…"}.
          New builds are published to GitHub Releases on every push; the app checks there, notifies you, and can
          download the APK automatically. Installing always needs your tap on Android's installer screen.
        </p>
        <div className="flex items-center justify-between">
          <span className="text-sm">Auto-check on app launch</span>
          <Switch checked={prefs.autoCheck} onCheckedChange={(v) => patch({ autoCheck: v })} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">Auto-download update</span>
          <Switch checked={prefs.autoDownload} onCheckedChange={(v) => patch({ autoDownload: v })} />
        </div>
        <Button variant="outline" className="w-full" disabled={busy} onClick={() => void check()}>
          {busy ? "Checking…" : "Check for updates now"}
        </Button>
        {status && <p className="text-xs text-muted-foreground">{status}</p>}
        {progress !== null && !downloaded && (
          <p className="text-xs text-muted-foreground">Downloading… {Math.round(progress * 100)}%</p>
        )}
        {release && !downloaded && (
          <Button
            className="w-full"
            disabled={progress !== null}
            onClick={async () => {
              try {
                await startUpdateDownload(release);
                setProgress(0);
                setStatus("Downloading update…");
              } catch {
                setStatus("Download failed to start.");
              }
            }}
          >
            Download update 1.0.{release.versionCode}
          </Button>
        )}
        {downloaded && (
          <Button
            className="w-full"
            onClick={async () => {
              try {
                await installDownloadedUpdate();
              } catch (err) {
                toast(err instanceof Error ? err.message : "Could not open the installer");
              }
            }}
          >
            Install update
          </Button>
        )}
        {prefs.lastCheckedAt && (
          <p className="text-[11px] text-muted-foreground">
            Last checked: {new Date(prefs.lastCheckedAt).toLocaleString()}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
