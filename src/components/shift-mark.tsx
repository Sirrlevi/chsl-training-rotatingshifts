import { cn } from "@/lib/utils";
import type { ResolvedShift } from "@/lib/shiftlife/types";

export function ShiftMark({ shift, large }: { shift: ResolvedShift; large?: boolean }) {
  const letter = shift.code ?? (shift.sundayJob ? "S" : "O");
  const tone =
    shift.code === "A" ? "text-shift-a" : shift.code === "B" ? "text-shift-b" : shift.code === "C" ? "text-shift-c" : "text-muted-foreground";
  return (
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "stamp flex items-center justify-center rounded-md shadow-[var(--shadow-border)]",
          large ? "size-16 text-4xl" : "size-12 text-2xl",
          tone,
        )}
      >
        {letter}
      </div>
      <div>
        <p className={cn("font-medium", large ? "text-lg" : "text-sm")}>{shift.label}</p>
        {shift.overnight && shift.endDate ? (
          <p className="text-xs text-muted-foreground">Ends {shift.endDate}</p>
        ) : shift.kind === "LEAVE" ? (
          <p className="text-xs text-muted-foreground">Leave override</p>
        ) : null}
      </div>
    </div>
  );
}
