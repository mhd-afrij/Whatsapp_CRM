"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

function SheetContent({
  className,
  children,
  title = "Navigation",
  side = "left",
}: {
  className?: string;
  children: React.ReactNode;
  title?: string;
  side?: "left" | "right";
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-[2px]" />
      <DialogPrimitive.Popup
        aria-label={title}
        className={cn(
          "fixed inset-y-0 z-50 flex flex-col bg-white outline-none dark:border-zinc-800 dark:bg-zinc-950",
          side === "right"
            ? "right-0 w-full sm:w-[540px] border-l border-zinc-200"
            : "left-0 w-[260px] border-r border-zinc-200",
          className,
        )}
      >
        <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        <DialogPrimitive.Close
          aria-label="Close navigation"
          className="absolute top-3 right-3 inline-flex size-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
        >
          <X className="size-4" />
        </DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

export { Sheet, SheetTrigger, SheetClose, SheetContent };
