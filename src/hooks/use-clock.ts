import { useEffect, useState } from "react";
import { useAppStore } from "@/lib/shiftlife/store";
import { dateKeyInZone, formatClock, minutesOfDay } from "@/lib/shiftlife/time";

export function useClock() {
  const tz = useAppStore((s) => s.shift.timezone);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);
  return {
    now,
    dateKey: dateKeyInZone(now, tz),
    clock: formatClock(now, tz),
    minutes: minutesOfDay(now, tz),
    tz,
  };
}
