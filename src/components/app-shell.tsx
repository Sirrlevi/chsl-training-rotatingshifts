import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { BookOpen, CalendarClock, ChevronRight, Home, Keyboard, MoreHorizontal, Settings } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { to: "/", label: "Home", icon: Home },
  { to: "/planner", label: "Plan", icon: CalendarClock },
  { to: "/study", label: "Study", icon: BookOpen },
  { to: "/typing", label: "Type", icon: Keyboard },
] as const;

const MORE = [
  { to: "/attendance", label: "Attendance" },
  { to: "/calendar", label: "Calendar" },
  { to: "/salary", label: "Salary" },
  { to: "/fitness", label: "Fitness" },
  { to: "/sleep", label: "Sleep" },
  { to: "/analytics", label: "Analytics" },
  { to: "/exam", label: "Exam tracker" },
  { to: "/income", label: "Income" },
  { to: "/holidays", label: "Holidays" },
  { to: "/mistakes", label: "Mistake notebook" },
  { to: "/settings", label: "Settings" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur-sm">
        <Link to="/" className="font-display text-xl tracking-tight">
          ShiftLife
        </Link>
        <Link
          to="/settings"
          className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
          aria-label="Settings"
        >
          <Settings className="size-5" />
        </Link>
      </header>
      <main className="safe-bottom mx-auto w-full max-w-lg px-4 pt-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY.map((item) => {
            const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                  active ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" />
                {item.label}
              </Link>
            );
          })}
          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                  MORE.some((m) => pathname.startsWith(m.to)) ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <MoreHorizontal className="size-5" />
                More
              </button>
            </SheetTrigger>
            <SheetContent title="More">
              <div className="grid gap-2">
                {MORE.map((m) => (
                  <Link
                    key={m.to}
                    to={m.to}
                    className="flex min-h-12 items-center justify-between rounded-lg bg-muted px-3 text-sm"
                  >
                    {m.label}
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </div>
  );
}
