import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-zinc-200 bg-zinc-100 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-100",
        primary:
          "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300",
        good: "border-[#15803d]/25 bg-[#15803d]/10 text-[#15803d] dark:border-[#22c55e]/30 dark:bg-[#15803d]/20 dark:text-[#4ade80]",
        warning:
          "border-[#b77a00]/25 bg-[#b77a00]/10 text-[#b77a00] dark:border-[#f59e0b]/30 dark:bg-[#b77a00]/20 dark:text-[#fbbf24]",
        serious:
          "border-[#c4572a]/25 bg-[#c4572a]/10 text-[#c4572a] dark:border-[#fb923c]/30 dark:bg-[#c4572a]/20 dark:text-[#fb923c]",
        critical:
          "border-[#dc3c3d]/25 bg-[#dc3c3d]/10 text-[#dc3c3d] dark:border-[#f87171]/30 dark:bg-[#dc3c3d]/20 dark:text-[#f87171]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
