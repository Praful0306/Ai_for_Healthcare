import React, { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/common/MotionKit";

export type TelemetryTone = "cyan" | "teal" | "amber" | "danger" | "emerald";

const RING_STROKE: Record<TelemetryTone, { start: string; end: string; glow: string }> = {
  cyan: {
    start: "#22D3EE",
    end: "#0891B2",
    glow: "rgba(34, 211, 238, 0.42)",
  },
  teal: {
    start: "#2DD4BF",
    end: "#0D9488",
    glow: "rgba(45, 212, 191, 0.4)",
  },
  amber: {
    start: "#FBBF24",
    end: "#D97706",
    glow: "rgba(245, 158, 11, 0.45)",
  },
  danger: {
    start: "#FB7185",
    end: "#DC2626",
    glow: "rgba(244, 63, 94, 0.45)",
  },
  emerald: {
    start: "#34D399",
    end: "#059669",
    glow: "rgba(16, 185, 129, 0.42)",
  },
};

export interface TelemetryRingProps {
  /** Percentage value from 0 to 100. */
  value: number;
  /** Diameter in pixels. */
  size?: number;
  /** Ring thickness in pixels. */
  strokeWidth?: number;
  tone?: TelemetryTone;
  label?: string;
  sublabel?: string;
  suffix?: string;
  className?: string;
}

/**
 * Animated SVG circular telemetry ring with obsidian track,
 * multi-stop metallic gradient stroke, and smooth mount sweep.
 */
export function TelemetryRing({
  value,
  size = 112,
  strokeWidth = 9,
  tone = "cyan",
  label,
  sublabel,
  suffix = "%",
  className,
}: TelemetryRingProps) {
  const gradId = useId().replace(/:/g, "");
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const [animatedPct, setAnimatedPct] = useState(0);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setAnimatedPct(clamped);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [clamped]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - animatedPct / 100);
  const palette = RING_STROKE[tone];

  return (
    <div className={cn("inline-flex flex-col items-center gap-2 text-center", className)}>
      <div
        className="relative inline-flex items-center justify-center rounded-full"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`ring-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.start} />
              <stop offset="100%" stopColor={palette.end} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-900/10 dark:text-white/10"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#ring-${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              filter: `drop-shadow(0 0 8px ${palette.glow})`,
              transition: "stroke-dashoffset 1.05s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-xl font-extrabold tracking-tight text-[var(--fg)] tabular-nums">
            <AnimatedNumber value={`${Math.round(clamped)}${suffix}`} />
          </span>
        </div>
      </div>
      {(label || sublabel) && (
        <div className="space-y-0.5">
          {label && (
            <p className="text-xs font-bold tracking-wide text-[var(--fg)]">{label}</p>
          )}
          {sublabel && <p className="text-[11px] text-[var(--muted)]">{sublabel}</p>}
        </div>
      )}
    </div>
  );
}

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: "clay" | "glass" | "molten";
}

/**
 * Interactive tactile card supporting Claymorphism / Liquid Glass / Molten Amber
 * finishes with a mouse-reactive surface spotlight (`--mx` / `--my`).
 */
export function SpotlightCard({
  surface = "clay",
  className,
  onPointerMove,
  children,
  ...rest
}: SpotlightCardProps) {
  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    onPointerMove?.(e);
  };

  const baseSurface =
    surface === "molten"
      ? "morphism-molten"
      : surface === "glass"
        ? "morphism-glass"
        : "morphism-clay";

  return (
    <div
      onPointerMove={handleMove}
      className={cn(baseSurface, "spotlight-surface relative overflow-hidden", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface PulseBeaconProps {
  tone?: TelemetryTone;
  label?: string;
  className?: string;
}

const BEACON_DOT: Record<TelemetryTone, string> = {
  cyan: "bg-[#22D3EE] shadow-[0_0_12px_rgba(34,211,238,0.8)]",
  teal: "bg-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.8)]",
  amber: "bg-[#F59E0B] shadow-[0_0_12px_rgba(245,158,11,0.85)]",
  danger: "bg-[#F43F5E] shadow-[0_0_12px_rgba(244,63,94,0.85)]",
  emerald: "bg-[#10B981] shadow-[0_0_12px_rgba(16,185,129,0.8)]",
};

const BEACON_PING: Record<TelemetryTone, string> = {
  cyan: "bg-[#22D3EE]/50",
  teal: "bg-[#2DD4BF]/50",
  amber: "bg-[#F59E0B]/50",
  danger: "bg-[#F43F5E]/55",
  emerald: "bg-[#10B981]/50",
};

/**
 * Live hardware status beacon with subtle radar ring ripple.
 */
export function PulseBeacon({ tone = "cyan", label, className }: PulseBeaconProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span
          className={cn(
            "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 motion-reduce:hidden",
            BEACON_PING[tone],
          )}
        />
        <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", BEACON_DOT[tone])} />
      </span>
      {label && (
        <span className="font-mono text-[11px] font-semibold tracking-wider uppercase text-[var(--muted)]">
          {label}
        </span>
      )}
    </span>
  );
}
