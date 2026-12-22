"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

/** A dialog that comes up from the bottom of the window, within reach of a thumb (D-74): what a
 *  phone has no room to show all the time. Its title and its foot stay while the middle scrolls. */
function SheetContent({ title, closeLabel, footer, className, children }: {
  title: string; closeLabel: string; footer?: React.ReactNode; className?: string; children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="sheet-overlay fixed inset-0 z-50 bg-black/40" />
      <DialogPrimitive.Content aria-describedby={undefined}
                               className={cn("sheet-content fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-2xl border border-b-0 border-border bg-card shadow-pop outline-none", className)}>
        <div className="flex items-center justify-between gap-3 border-b border-border py-2 pl-4 pr-2">
          <DialogPrimitive.Title className="min-w-0 truncate text-base font-semibold">{title}</DialogPrimitive.Title>
          <DialogPrimitive.Close aria-label={closeLabel} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-5" aria-hidden />
          </DialogPrimitive.Close>
        </div>
        <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain p-4", !footer && "pb-[calc(1rem+env(safe-area-inset-bottom))]")}>{children}</div>
        {footer && <div className="flex items-center gap-2 border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export { Sheet, SheetTrigger, SheetClose, SheetContent };
