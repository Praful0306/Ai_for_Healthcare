import { useQuery } from "@tanstack/react-query";
import { Calendar, ClipboardCheck, Inbox, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { DoctorDashboard } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GrantCountdown } from "@/features/doctor/components/GrantCountdown";

export function DoctorDashboardPage() {
  const t = useT("doctor");
  const lang = getAppLanguage();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "dashboard"],
    queryFn: () => apiFetch<DoctorDashboard>("GET", "/doctor/dashboard"),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle")}
        actions={
          <Button asChild variant="outline">
            <Link to="/d/review">{t("dashboard.viewReviewQueue")}</Link>
          </Button>
        }
      />

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("dashboard.kpiAppointments")}
          value={data.todays_appointments.length}
          icon={<Calendar className="h-5 w-5" />}
          tone="teal"
        />
        <StatCard
          label={t("dashboard.kpiReferrals")}
          value={data.open_referrals.length}
          icon={<Inbox className="h-5 w-5" />}
          tone={data.open_referrals.some((r) => r.urgency === "EMERGENCY") ? "danger" : "amber"}
        />
        <StatCard
          label={t("dashboard.kpiReviews")}
          value={data.pending_reviews_count}
          icon={<ClipboardCheck className="h-5 w-5" />}
          tone={data.pending_reviews_count > 0 ? "amber" : "success"}
        />
        <StatCard
          label={t("dashboard.kpiGrants")}
          value={data.active_grants.length}
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="default"
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.appointmentsHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.todays_appointments.length === 0 ? (
              <EmptyState title={t("dashboard.appointmentsEmpty")} />
            ) : (
              data.todays_appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] p-3"
                >
                  <div>
                    <p className="font-bold text-[var(--fg)]">{appt.patient_name}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {fmtDateTime(appt.slot_start, lang)} · {appt.mode}
                    </p>
                  </div>
                  <Badge
                    variant={
                      appt.confirmation_status === "CONFIRMED_BY_PATIENT"
                        ? "success"
                        : appt.confirmation_status === "NO_RESPONSE"
                          ? "destructive"
                          : "warning"
                    }
                  >
                    {t(`dashboard.confirmation.${appt.confirmation_status}`)}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.referralsHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.open_referrals.length === 0 ? (
              <EmptyState title={t("dashboard.referralsEmpty")} />
            ) : (
              data.open_referrals.map((ref) => (
                <div
                  key={ref.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[var(--fg)]">{ref.patient_name}</span>
                      <Badge variant={ref.urgency === "EMERGENCY" ? "destructive" : "warning"}>
                        {t(`referrals.urgencies.${ref.urgency}`)}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--muted)]">
                      {t(`referrals.reasonCategories.${ref.reason_category}`)} · {ref.from_asha_name}
                    </p>
                  </div>
                  <Button asChild size="sm">
                    <Link to={`/d/referrals/${ref.id}`}>{t("dashboard.openPacket")}</Link>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.grantsHeading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.active_grants.length === 0 ? (
            <EmptyState title={t("dashboard.grantsEmpty")} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {data.active_grants.map((grant) => (
                <div
                  key={grant.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] p-3.5"
                >
                  <div className="space-y-1.5">
                    <p className="font-bold text-[var(--fg)]">
                      {grant.patient_name ?? grant.patient_id}
                    </p>
                    <GrantCountdown expiresAt={grant.expires_at} />
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/d/patients/${grant.patient_id}`}>
                      {t("dashboard.openPatient")}
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
