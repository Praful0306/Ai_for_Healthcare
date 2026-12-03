import React, { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function MotionPage({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("panel-enter space-y-6", className)}>{children}</div>;
}

export function MotionStagger({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("stagger-group", className)}>{children}</div>;
}

export function MotionItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("panel-enter-item h-full", className)}>{children}</div>;
}

export function AnimatedNumber({ value }: { value: number | string }) {
  const reduce = useReducedMotion();
  const isPureNumber = typeof value === "number" && Number.isFinite(value);
  const [display, setDisplay] = useState<number>(isPureNumber ? value : 0);

  useEffect(() => {
    if (!isPureNumber) return;
    if (reduce || value === 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const duration = 520;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(Math.round(value * eased));
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPureNumber, reduce, value]);

  if (!isPureNumber) {
    return <>{value}</>;
  }
  return <>{display}</>;
}

export type GlyphTone = "teal" | "amber" | "danger" | "success";

const GLYPH_COLOR: Record<GlyphTone, string> = {
  teal: "bg-[#0D6960] dark:bg-[#22C3B2]",
  amber: "bg-[#B45309] dark:bg-[#DDB371]",
  danger: "bg-[#DC2626] dark:bg-[#F87171]",
  success: "bg-[#16A34A] dark:bg-[#34D399]",
};

/**
 * Three-node Solid Glass status glyph inspired by Deeplethe's status-glyph pattern.
 */
export function StatusGlyph({
  tone = "teal",
  active = true,
  className,
}: {
  tone?: GlyphTone;
  active?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const color = GLYPH_COLOR[tone];

  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex items-center gap-[3px]", className)}
    >
      {[0, 1, 2].map((idx) => (
        <span
          key={idx}
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            color,
            active && !reduce && "animate-pulse",
          )}
          style={
            active && !reduce
              ? { animationDelay: `${idx * 220}ms`, animationDuration: "1.6s" }
              : undefined
          }
        />
      ))}
    </span>
  );
}
