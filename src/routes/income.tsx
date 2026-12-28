import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClock } from "@/hooks/use-clock";
import { monthIncome } from "@/lib/shiftlife/analytics";
import { useAppStore } from "@/lib/shiftlife/store";
import type { IncomeEntry } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/income")({ component: IncomePage });

function IncomePage() {
  const { dateKey } = useClock();
  const rows = useAppStore((s) => s.income);
  const add = useAppStore((s) => s.logIncome);
  const remove = useAppStore((s) => s.removeIncome);
  const summary = monthIncome(useAppStore.getState(), dateKey);
  const [amount, setAmount] = useState("15000");
  const [kind, setKind] = useState<IncomeEntry["kind"]>("salary");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(dateKey);

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Income</h1>
      <p className="text-sm text-muted-foreground">Factory pay, overtime and Sunday work. Figures are what you enter.</p>
      <Card>
        <CardContent>
          <p className="text-xs text-muted-foreground">This month</p>
          <p className="font-display text-3xl tabular-nums">₹{summary.total.toLocaleString("en-IN")}</p>
          <p className="text-xs text-muted-foreground">
            {Object.entries(summary.byKind)
              .map(([k, v]) => `${k} ₹${v}`)
              .join(" · ") || "Nothing logged"}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2">
          <Label>Date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="flex flex-wrap gap-1">
            {(["salary", "overtime", "sunday", "other"] as const).map((k) => (
              <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => setKind(k)}>
                {k}
              </Button>
            ))}
          </div>
          <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" />
          <Button
            className="w-full"
            onClick={() => {
              add({ date, kind, amount: Number(amount) || 0, note });
              setNote("");
            }}
          >
            Add
          </Button>
        </CardContent>
      </Card>
      <div className="space-y-2">
        {rows
          .slice()
          .reverse()
          .map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
              <span>
                {r.date} · {r.kind} · ₹{r.amount} {r.note}
              </span>
              <Button size="sm" variant="ghost" onClick={() => remove(r.id)}>
                Remove
              </Button>
            </div>
          ))}
      </div>
    </div>
  );
}
