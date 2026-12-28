import type { ReactNode } from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/utils";

export const Sheet = Drawer.Root;
export const SheetTrigger = Drawer.Trigger;
export const SheetClose = Drawer.Close;

export function SheetContent({
  className,
  children,
  title,
}: {
  className?: string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <Drawer.Portal>
      <Drawer.Overlay className="fixed inset-0 z-50 bg-background/70" />
      <Drawer.Content
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[88vh] flex-col rounded-t-xl bg-card text-card-foreground shadow-[var(--shadow-border)]",
          className,
        )}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-border" />
        <Drawer.Title className={title ? "font-display px-4 pt-3 text-xl" : "sr-only"}>
          {title ?? "Panel"}
        </Drawer.Title>
        <div className="overflow-y-auto p-4 pb-8">{children}</div>
      </Drawer.Content>
    </Drawer.Portal>
  );
}
