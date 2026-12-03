import { PhoneCall } from "lucide-react";
import type { TriageResult } from "@contracts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { RiskBadge } from "@/components/common/RiskBadge";
import { Button } from "@/components/ui/button";

export interface RiskBannerProps {
  result: TriageResult;
  className?: string;
}

export function RiskBanner({ result, className }: RiskBannerProps) {
  const t = useT("common");

  const borderTone =
    result.risk === "EMERGENCY"
      ? "border-[#DC2626] bg-[#DC2626]/10"
      : result.risk === "HIGH"
        ? "border-[#EA580C] bg-[#EA580C]/10"
        : result.risk === "MEDIUM"
          ? "border-[#CA8A04] bg-[#CA8A04]/10"
          : "border-[#16A34A] bg-[#16A34A]/10";

  return (
    <div
      role={result.risk === "EMERGENCY" ? "alert" : "region"}
      aria-live={result.risk === "EMERGENCY" ? "assertive" : "polite"}
      className={cn("glass-card space-y-3 border-2 p-4 sm:p-5", borderTone, className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RiskBadge level={result.risk} />
        {result.call_108 && (
          <Button asChild variant="destructive" size="sm">
            <a href="tel:108">
              <PhoneCall className="h-4 w-4" />
              <span>{t("call108")}</span>
            </a>
          </Button>
        )}
      </div>

      {result.call_108 && (
        <p className="text-sm font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
          {t("emergencyBanner")}
        </p>
      )}

      {result.red_flags.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {result.red_flags.map((flag) => (
            <li
              key={flag}
              className="rounded-full border border-[#DC2626]/30 bg-[#DC2626]/10 px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
            >
              {flag}
            </li>
          ))}
        </ul>
      )}

      <p className="text-sm leading-relaxed text-[var(--fg)]">{result.advice_text}</p>

      <p className="text-xs text-[var(--muted)]">{result.disclaimer || t("disclaimer")}</p>
    </div>
  );
}
