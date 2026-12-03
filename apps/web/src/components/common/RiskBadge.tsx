import { AlertCircle, AlertTriangle, CheckCircle2, OctagonAlert } from "lucide-react";
import type { RiskLevel } from "@contracts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const RISK_STYLES: Record<RiskLevel, { bg: string; symbol: string; Icon: typeof CheckCircle2 }> = {
  LOW: {
    bg: "border-[#16A34A]/35 bg-[#16A34A]/12 text-[#15803D] dark:text-[#86EFAC]",
    symbol: "✓",
    Icon: CheckCircle2,
  },
  MEDIUM: {
    bg: "border-[#CA8A04]/40 bg-[#CA8A04]/12 text-[#A16207] dark:text-[#FCD34D]",
    symbol: "!",
    Icon: AlertCircle,
  },
  HIGH: {
    bg: "border-[#EA580C]/40 bg-[#EA580C]/14 text-[#C2410C] dark:text-[#FDBA74]",
    symbol: "▲",
    Icon: AlertTriangle,
  },
  EMERGENCY: {
    bg: "border-[#DC2626]/50 bg-[#DC2626]/16 text-[#B91C1C] dark:text-[#FCA5A5]",
    symbol: "⬣",
    Icon: OctagonAlert,
  },
};

export interface RiskBadgeProps {
  level: RiskLevel;
  className?: string;
}

export function RiskBadge({ level, className }: RiskBadgeProps) {
  const t = useT("common");
  const cfg = RISK_STYLES[level];
  const Icon = cfg.Icon;

  return (
    <span
      role="status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide uppercase",
        cfg.bg,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span aria-hidden="true">{cfg.symbol}</span>
      <span>{t(`risk.${level}`)}</span>
    </span>
  );
}
