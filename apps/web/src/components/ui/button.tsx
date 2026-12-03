import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-sm font-semibold transition-[transform,box-shadow,background-color,border-color,filter] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-[#38BDF8] to-[#0891B2] dark:from-[#22D3EE] dark:to-[#0D9488] text-[#031F26] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.55),inset_0_-2px_4px_rgba(0,0,0,0.28),0_10px_22px_-6px_rgba(34,211,238,0.4)] hover:brightness-105 active:translate-y-[1px] active:scale-[0.985]",
        destructive:
          "bg-gradient-to-b from-[#EF4444] to-[#B91C1C] text-white shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.35),0_10px_20px_-6px_rgba(220,38,38,0.45)] hover:brightness-110 active:translate-y-[1px]",
        outline:
          "border border-[var(--border)] bg-white/60 dark:bg-white/[0.04] text-[var(--fg)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[var(--primary)]/10 hover:border-[var(--primary)]/50 active:translate-y-[1px]",
        secondary:
          "morphism-clay text-[var(--fg)] hover:brightness-105",
        ghost:
          "text-[var(--fg)] hover:bg-[var(--primary)]/10",
        link: "text-[var(--primary)] underline-offset-4 hover:underline",
        accent:
          "bg-gradient-to-b from-[#FBBF24] to-[#D97706] text-[#1A0D02] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.5),inset_0_-2px_4px_rgba(0,0,0,0.3),0_10px_22px_-6px_rgba(245,158,11,0.45)] hover:brightness-105 active:translate-y-[1px]",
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
