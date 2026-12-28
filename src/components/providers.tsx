import { type ReactNode, useEffect } from "react";
import { Toaster } from "sonner";
import { useAppStore } from "@/lib/shiftlife/store";
import { dateKeyInZone, minutesOfDay } from "@/lib/shiftlife/time";
import { syncNativeReminders, tickReminders } from "@/lib/shiftlife/notifications";
import { isNativeApp } from "@/lib/shiftlife/native";
import { AppShell } from "@/components/app-shell";
import { Onboarding } from "@/components/onboarding";
import { UpdatePrompt } from "@/components/update-prompt";

export function AppProviders({ children }: { children: ReactNode }) {
  const theme = useAppStore((s) => s.settings.theme);
  const hydrateDone = useAppStore((s) => s.hydrateDone);

  useEffect(() => {
    const unsub = useAppStore.persist.onFinishHydration(() => {
      useAppStore.getState().setHydrateDone(true);
    });
    void useAppStore.persist.rehydrate();
    if (useAppStore.persist.hasHydrated()) {
      useAppStore.getState().setHydrateDone(true);
    }
    return unsub;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
  }, [theme]);

  useEffect(() => {
    if (!hydrateDone) return;
    const st = useAppStore.getState();
    const today = dateKeyInZone(new Date(), st.shift.timezone);
    const has = st.tasks.some((t) => t.date === today);
    if (!has) st.generateRange(today, 7);
  }, [hydrateDone]);

  // Android app: keep phone-scheduled reminders in step with the plan.
  useEffect(() => {
    if (!hydrateDone || !isNativeApp()) return;
    let timer: number | undefined;
    const run = () => {
      void syncNativeReminders(useAppStore.getState()).catch(() => {});
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 2000);
    };
    run();
    const unsub = useAppStore.subscribe(later);
    document.addEventListener("visibilitychange", later);
    return () => {
      unsub();
      document.removeEventListener("visibilitychange", later);
      window.clearTimeout(timer);
    };
  }, [hydrateDone]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useAppStore.getState();
      const now = new Date();
      const key = dateKeyInZone(now, st.shift.timezone);
      tickReminders(st, now, key, minutesOfDay(now, st.shift.timezone), st.markNotified);
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      <AppShell>
        {children}
        <Onboarding />
        <UpdatePrompt />
      </AppShell>
      <Toaster
        theme={theme === "dark" ? "dark" : "light"}
        position="top-center"
        toastOptions={{ className: "font-sans" }}
      />
    </>
  );
}
