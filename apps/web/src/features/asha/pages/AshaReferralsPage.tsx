import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Send } from "lucide-react";
import { Link } from "react-router-dom";
import type { Referral } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ReferralTimeline } from "@/features/asha/components/ReferralTimeline";

export function AshaReferralsPage() {
  const t = useT("asha");
  const lang = getAppLanguage();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["asha", "referrals"],
    queryFn: () => apiFetch<Referral[]>("GET", "/asha/referrals"),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader title={t("referrals.title")} subtitle={t("referrals.subtitle")} />

      {!data || data.length === 0 ? (
        <EmptyState
          icon={<Send className="h-6 w-6" />}
          title={t("referrals.emptyTitle")}
          hint={t("referrals.emptyHint")}
        />
      ) : (
        <div className="space-y-4">
          {data.map((ref) => (
            <Card key={ref.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle>
                      <Link
                        to={`/a/patients/${ref.patient_id}`}
                        className="hover:text-[var(--primary)]"
                      >
                        {ref.patient_name}
                      </Link>
                    </CardTitle>
                    <p className="text-sm text-[var(--muted)]">
                      {ref.patient_health_id} · {t("referrals.toFacility", { facility: ref.to_facility_name })}
                    </p>
                  </div>
                  <Badge variant={ref.urgency === "EMERGENCY" ? "destructive" : "warning"}>
                    {t(`wizard.urgencies.${ref.urgency}`)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <ReferralTimeline status={ref.status} />

                <p className="text-base text-[var(--fg)]">{ref.reason_text}</p>

                {ref.appointment_slot_start && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-3 py-1 text-sm font-semibold text-[var(--primary)]">
                    <CalendarClock className="h-4 w-4" />
                    <span>
                      {t("referrals.autoBookedSlot", {
                        slot: fmtDateTime(ref.appointment_slot_start, lang),
                      })}
                    </span>
                  </div>
                )}

                {ref.doctor_response && (
                  <div className="rounded-[10px] border border-[var(--border)] bg-slate-50/70 p-3 dark:bg-white/5">
                    <p className="text-xs font-bold uppercase text-[var(--muted)]">
                      {t("referrals.doctorResponse")}
                    </p>
                    <p className="text-sm text-[var(--fg)]">{ref.doctor_response}</p>
                  </div>
                )}

                {ref.advice_for_asha && (
                  <div className="rounded-[10px] border border-[var(--primary)]/35 bg-[var(--primary)]/10 p-3">
                    <p className="text-xs font-bold uppercase text-[var(--primary)]">
                      {t("referrals.doctorAdvice")}
                    </p>
                    <p className="text-sm font-semibold text-[var(--fg)]">{ref.advice_for_asha}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
