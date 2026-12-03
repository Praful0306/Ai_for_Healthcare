import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[var(--primary)] text-[var(--primary-fg)]",
        secondary: "border-[var(--border)] bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-[var(--fg)]",
        destructive: "border-[#DC2626]/30 bg-[#DC2626]/12 text-[#DC2626] dark:text-[#FCA5A5]",
        warning: "border-[#CA8A04]/35 bg-[#CA8A04]/12 text-[#A16207] dark:text-[#FCD34D]",
        success: "border-[#16A34A]/30 bg-[#16A34A]/12 text-[#15803D] dark:text-[#86EFAC]",
        outline: "border-[var(--border)] text-[var(--fg)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
