import React from "react";
import { cn } from "@/lib/utils";
import { AnimatedNumber, StatusGlyph, type GlyphTone } from "@/components/common/MotionKit";

export type StatTone = "default" | "teal" | "amber" | "danger" | "success";

const TONE_BORDER: Record<StatTone, string> = {
  default: "border-t-[#0891B2] dark:border-t-[#22D3EE]",
  teal: "border-t-[#0D9488] dark:border-t-[#2DD4BF]",
  amber: "border-t-[#D97706] dark:border-t-[#F59E0B]",
  danger: "border-t-[#E11D48] dark:border-t-[#F43F5E]",
  success: "border-t-[#059669] dark:border-t-[#10B981]",
};

const TONE_AURA: Record<StatTone, string> = {
  default: "from-[#22D3EE]/12 via-transparent to-transparent",
  teal: "from-[#2DD4BF]/14 via-transparent to-transparent",
  amber: "from-[#F59E0B]/15 via-transparent to-transparent",
  danger: "from-[#F43F5E]/16 via-transparent to-transparent",
  success: "from-[#10B981]/14 via-transparent to-transparent",
};

const TONE_GLYPH: Record<StatTone, GlyphTone> = {
  default: "teal",
  teal: "teal",
  amber: "amber",
  danger: "danger",
  success: "success",
};

const TONE_ICON_BG: Record<StatTone, string> = {
  default: "bg-[#22D3EE]/14 text-[#0891B2] dark:text-[#22D3EE] border-[#22D3EE]/35",
  teal: "bg-[#2DD4BF]/14 text-[#0D9488] dark:text-[#2DD4BF] border-[#2DD4BF]/35",
  amber: "bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24] border-[#F59E0B]/35",
  danger: "bg-[#F43F5E]/15 text-[#E11D48] dark:text-[#FB7185] border-[#F43F5E]/35",
  success: "bg-[#10B981]/14 text-[#059669] dark:text-[#34D399] border-[#10B981]/35",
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
  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      onPointerMove={handleMove}
      className={cn(
        "morphism-clay spotlight-surface relative flex h-full flex-col justify-between overflow-hidden border-t-2 p-4 sm:p-5",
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
