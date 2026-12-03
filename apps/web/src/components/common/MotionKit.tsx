import React, { useEffect, useState } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { cn } from "@/lib/utils";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function MotionPage({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: EASE_OUT_EXPO }}
      className={cn("space-y-6", className)}
    >
      {children}
    </motion.div>
  );
}

const staggerVariants: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.04,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.38, ease: EASE_OUT_EXPO },
  },
};

const reducedItemVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.2 } },
};

export function MotionStagger({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      variants={reduce ? undefined : staggerVariants}
      initial="hidden"
      animate="show"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      variants={reduce ? reducedItemVariants : itemVariants}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({ value }: { value: number | string }) {
  const reduce = useReducedMotion();
  const isPureNumber = typeof value === "number" && Number.isFinite(value);
  const [display, setDisplay] = useState<number>(isPureNumber ? (reduce ? value : 0) : 0);

  useEffect(() => {
    if (!isPureNumber) return;
    if (reduce || value === 0) {
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const duration = 560;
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
  teal: "bg-[#0F766E] dark:bg-[#2DD4BF]",
  amber: "bg-[#D97706] dark:bg-[#F59E0B]",
  danger: "bg-[#DC2626] dark:bg-[#FB7185]",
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
