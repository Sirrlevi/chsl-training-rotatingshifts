import { useState } from "react";
import { useAppStore } from "@/lib/shiftlife/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function Onboarding() {
  const done = useAppStore((s) => s.onboardingComplete);
  const complete = useAppStore((s) => s.completeOnboarding);
  const shift = useAppStore((s) => s.shift);
  const sunday = useAppStore((s) => s.sundayJob);
  const patchShift = useAppStore((s) => s.patchShift);
  const [name, setName] = useState("");
  const [sundayOn, setSundayOn] = useState(sunday.enabled);
  const [step, setStep] = useState(0);
  if (done) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 sm:items-center">
      <div className="timesheet w-full max-w-md rounded-xl bg-card p-5">
        {step === 0 && (
          <div className="space-y-3">
            <p className="text-xs tracking-widest text-muted-foreground uppercase">Welcome</p>
            <h1 className="font-display text-3xl">Built around your roster, not a 9–5 fantasy.</h1>
            <p className="text-sm text-muted-foreground">
              Cycle starts Monday 21 September 2026 as A, then C, then B. Sundays are a separate job unless you turn that off.
            </p>
            <Label htmlFor="name">What should we call you?</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
            <Button className="w-full" onClick={() => setStep(1)}>
              Continue
            </Button>
          </div>
        )}
        {step === 1 && (
          <div className="space-y-3">
            <h2 className="font-display text-2xl">Factory cycle</h2>
            <p className="text-sm text-muted-foreground">
              A 06:00–14:00 · C 22:00–06:00 next day · B 14:00–22:00. Sunday is skipped in the factory cycle by default.
            </p>
            <div className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="text-sm font-medium">Sunday job</p>
                <p className="text-xs text-muted-foreground">
                  {sunday.start}–{sunday.end}, ₹{sunday.payInr}
                </p>
              </div>
              <Switch checked={sundayOn} onCheckedChange={setSundayOn} />
            </div>
            <Label htmlFor="commute">Commute (minutes)</Label>
            <Input
              id="commute"
              type="number"
              defaultValue={shift.commuteMinutes}
              onChange={(e) => patchShift({ commuteMinutes: Number(e.target.value) || 0 })}
            />
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setStep(0)}>
                Back
              </Button>
              <Button className="flex-1" onClick={() => setStep(2)}>
                Continue
              </Button>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-3">
            <h2 className="font-display text-2xl">Study from zero</h2>
            <p className="text-sm text-muted-foreground">
              Maths starts at numbers and percentages. Sleep is never sacrificed for missed tasks. Exam dates you type are yours — not SSC notices.
            </p>
            <Button
              className="w-full"
              onClick={() => complete({ name, sundayEnabled: sundayOn })}
            >
              Open ShiftLife
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
