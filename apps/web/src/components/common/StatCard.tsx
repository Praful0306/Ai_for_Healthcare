import React from "react";
import { cn } from "@/lib/utils";

export type StatTone = "default" | "teal" | "amber" | "danger" | "success";

const TONE_BORDER: Record<StatTone, string> = {
  default: "border-t-[var(--primary)]",
  teal: "border-t-[#0F766E] dark:border-t-[#2DD4BF]",
  amber: "border-t-[#F59E0B]",
  danger: "border-t-[#DC2626]",
  success: "border-t-[#16A34A]",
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
        "glass-card border-t-2 p-4 transition-transform duration-150 hover:-translate-y-0.5",
        TONE_BORDER[tone],
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <dt className="text-xs font-bold tracking-wider uppercase text-[var(--muted)]">
          {label}
        </dt>
        {icon && <span className="text-[var(--primary)]">{icon}</span>}
      </div>
      <dd className="mt-2 font-display text-3xl font-bold leading-none text-[var(--fg)] tabular-nums">
        {value}
      </dd>
    </div>
  );
}
