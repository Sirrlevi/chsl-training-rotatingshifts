import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  tone = "default",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: "default" | "a" | "b" | "c" | "ok" | "warn" | "mute" }) {
  const tones = {
    default: "bg-muted text-foreground",
    a: "bg-shift-a/15 text-shift-a",
    b: "bg-shift-b/15 text-shift-b",
    c: "bg-shift-c/15 text-shift-c",
    ok: "bg-ok/15 text-ok",
    warn: "bg-warn/15 text-warn",
    mute: "bg-transparent text-muted-foreground shadow-[var(--shadow-border)]",
  };
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2 text-[11px] font-medium uppercase tracking-wider",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
