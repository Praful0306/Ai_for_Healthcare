import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--primary)] text-[var(--primary-fg)] shadow-sm hover:brightness-110 active:scale-[0.99]",
        destructive:
          "bg-[#DC2626] text-white shadow-sm hover:bg-[#B91C1C]",
        outline:
          "border border-[var(--border)] bg-transparent text-[var(--fg)] hover:bg-[var(--primary)]/10 hover:border-[var(--primary)]/50",
        secondary:
          "bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-white/10 dark:text-[var(--fg)] dark:hover:bg-white/15",
        ghost:
          "text-[var(--fg)] hover:bg-[var(--primary)]/10",
        link: "text-[var(--primary)] underline-offset-4 hover:underline",
        accent:
          "bg-[#F59E0B] text-slate-950 shadow-sm hover:bg-[#D97706] hover:text-white",
      },
      size: {
        default: "min-h-12 px-5 py-2.5",
        sm: "min-h-10 rounded-[8px] px-3.5 text-xs",
        lg: "min-h-13 rounded-[12px] px-7 text-base",
        icon: "h-12 w-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
