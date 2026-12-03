import { CheckCircle2, Circle, XCircle } from "lucide-react";
import type { ReferralStatus } from "@contracts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const STEPS: ReferralStatus[] = ["CREATED", "BOOKED", "ACKNOWLEDGED", "SEEN", "CLOSED"];

export function ReferralTimeline({ status }: { status: ReferralStatus }) {
  const t = useT("asha");

  if (status === "CANCELLED") {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DC2626]/30 bg-[#DC2626]/10 px-3 py-1 text-xs font-bold text-[#DC2626]">
        <XCircle className="h-4 w-4" />
        <span>{t("referrals.statuses.CANCELLED")}</span>
      </div>
    );
  }

  const activeIndex = STEPS.indexOf(status);

  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label={t("referrals.title")}>
      {STEPS.map((step, idx) => {
        const done = idx <= activeIndex;
        return (
          <li key={step} className="flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold",
                done
                  ? "border-[var(--primary)]/40 bg-[var(--primary)]/15 text-[var(--primary)]"
                  : "border-[var(--border)] text-[var(--muted)]",
              )}
            >
              {done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{t(`referrals.statuses.${step}`)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
