import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HOLIDAY_CATEGORIES, HOLIDAY_CATEGORY_META } from "@/lib/shiftlife/holiday-colors";
import { useAppStore } from "@/lib/shiftlife/store";
import type { HolidayCategory } from "@/lib/shiftlife/attendance-types";

export const Route = createFileRoute("/holidays")({ component: HolidaysPage });

function describeDate(h: { date?: string; monthDay?: string; recurringAnnually: boolean }): string {
  if (h.recurringAnnually && h.monthDay) {
    const [m, d] = h.monthDay.split("-");
    const monthName = new Date(2026, Number(m) - 1, 1).toLocaleDateString("en-US", { month: "long" });
    return `${monthName} ${Number(d)} · every year`;
  }
  return h.date ?? "—";
}

function HolidaysPage() {
  const state = useAppStore();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<HolidayCategory>("company");
  const [date, setDate] = useState("");
  const [recurring, setRecurring] = useState(true);
  const [paid, setPaid] = useState(true);
  const [description, setDescription] = useState("");

  const sortKey = (h: (typeof state.holidays)[number]) => h.date ?? `9999-${h.monthDay ?? "12-31"}`;
  const sorted = [...state.holidays].sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.name.localeCompare(b.name));

  const resetForm = () => {
    setName("");
    setCategory("company");
    setDate("");
    setRecurring(true);
    setPaid(true);
    setDescription("");
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Holidays</h1>
      <p className="text-sm text-muted-foreground">
        National, central gazetted and Haryana holidays for 2026–2027 are pre-loaded, plus restricted (optional)
        festivals — those show on the calendar as events and only count as a day off when you switch them on.
        Add your factory's own company holidays below.
      </p>

      <div className="flex flex-wrap gap-2">
        {HOLIDAY_CATEGORIES.map((c) => (
          <span key={c} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${HOLIDAY_CATEGORY_META[c].badge}`}>
            <span className={`size-2 rounded-full ${HOLIDAY_CATEGORY_META[c].dot}`} />
            {HOLIDAY_CATEGORY_META[c].label}
          </span>
        ))}
      </div>

      {!showForm ? (
        <Button className="w-full" onClick={() => setShowForm(true)}>
          + Add company / custom holiday
        </Button>
      ) : (
        <Card>
          <CardContent className="space-y-3">
            <h2 className="font-display text-xl">New holiday</h2>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Factory Foundation Day" />
            <Label>Category</Label>
            <div className="flex flex-wrap gap-2">
              {(["company", "optional", "custom", "working"] as HolidayCategory[]).map((c) => (
                <Button key={c} size="sm" variant={category === c ? "default" : "outline"} onClick={() => setCategory(c)}>
                  {HOLIDAY_CATEGORY_META[c].label}
                </Button>
              ))}
            </div>
            <Label>Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="flex items-center justify-between">
              <span className="text-sm">Repeats every year</span>
              <Switch checked={recurring} onCheckedChange={setRecurring} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm">Paid</span>
              <Switch checked={paid} onCheckedChange={setPaid} />
            </div>
            <Label>Description (optional)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={resetForm}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  if (!name.trim() || !date) {
                    toast("Name and date are required");
                    return;
                  }
                  state.addHoliday({
                    name: name.trim(),
                    category,
                    monthDay: recurring ? date.slice(5) : undefined,
                    date: recurring ? undefined : date,
                    recurringAnnually: recurring,
                    paid,
                    enabled: true,
                    description: description.trim() || undefined,
                  });
                  toast(`${name.trim()} added to the calendar`);
                  resetForm();
                }}
              >
                Save holiday
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {sorted.map((h) => (
          <Card key={h.id}>
            <CardContent className="flex items-center justify-between gap-2 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className={`size-2 shrink-0 rounded-full ${HOLIDAY_CATEGORY_META[h.category].dot}`} />
                  <span className="truncate text-sm font-medium">{h.name}</span>
                  {!h.verified && (
                    <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                      confirm date
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {describeDate(h)} · {h.enabled ? (h.paid ? "Paid" : "Unpaid") : "Event only — not a day off"}
                  {h.description ? ` · ${h.description}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch checked={h.enabled} onCheckedChange={(v) => state.toggleHoliday(h.id, v)} />
                {h.source === "custom" && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      state.removeHoliday(h.id);
                      toast(`${h.name} removed`);
                    }}
                  >
                    Delete
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
