import React from "react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, StatusGlyph, type GlyphTone } from "@/components/common/MotionKit";

export type StatTone = "default" | "teal" | "amber" | "danger" | "success";

const TONE_BORDER: Record<StatTone, string> = {
  default: "border-t-[var(--primary)]",
  teal: "border-t-[#0F766E] dark:border-t-[#2DD4BF]",
  amber: "border-t-[#F59E0B]",
  danger: "border-t-[#DC2626] dark:border-t-[#FB7185]",
  success: "border-t-[#16A34A] dark:border-t-[#34D399]",
};

const TONE_AURA: Record<StatTone, string> = {
  default: "from-[#2DD4BF]/14 via-transparent to-transparent",
  teal: "from-[#2DD4BF]/18 via-transparent to-transparent",
  amber: "from-[#F59E0B]/18 via-transparent to-transparent",
  danger: "from-[#FB7185]/22 via-transparent to-transparent",
  success: "from-[#34D399]/18 via-transparent to-transparent",
};

const TONE_GLYPH: Record<StatTone, GlyphTone> = {
  default: "teal",
  teal: "teal",
  amber: "amber",
  danger: "danger",
  success: "success",
};

const TONE_ICON_BG: Record<StatTone, string> = {
  default: "bg-[var(--primary)]/12 text-[var(--primary)] border-[var(--primary)]/25",
  teal: "bg-[#2DD4BF]/14 text-[#0F766E] dark:text-[#2DD4BF] border-[#2DD4BF]/30",
  amber: "bg-[#F59E0B]/14 text-[#D97706] dark:text-[#FBBF24] border-[#F59E0B]/30",
  danger: "bg-[#DC2626]/14 text-[#DC2626] dark:text-[#FB7185] border-[#FB7185]/35",
  success: "bg-[#16A34A]/14 text-[#16A34A] dark:text-[#34D399] border-[#34D399]/30",
};

export interface StatCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  tone?: StatTone;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon,
  tone = "default",
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "glass-card glass-interactive overflow-hidden border-t-2 p-4 sm:p-5",
        TONE_BORDER[tone],
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-85",
          TONE_AURA[tone],
        )}
      />
      <div className="relative flex items-start justify-between gap-2">
        <div className="space-y-1">
          <dt className="flex items-center gap-2 text-[11px] font-bold tracking-[0.09em] uppercase text-[var(--muted)]">
            <StatusGlyph tone={TONE_GLYPH[tone]} active={tone === "danger" || tone === "amber"} />
            <span>{label}</span>
          </dt>
        </div>
        {icon && (
          <span
            className={cn(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border",
              TONE_ICON_BG[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <dd className="relative mt-3 font-display text-3xl font-bold leading-none tracking-tight text-[var(--fg)] tabular-nums sm:text-4xl">
        <AnimatedNumber value={value} />
      </dd>
    </div>
  );
}
