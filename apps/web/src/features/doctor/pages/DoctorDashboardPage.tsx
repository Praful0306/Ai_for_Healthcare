import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, ClipboardCheck, Inbox, KeyRound, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { DoctorDashboard } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MotionItem,
  MotionPage,
  MotionStagger,
  PageHeader,
  StatCard,
  StatusGlyph,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GrantCountdown } from "@/features/doctor/components/GrantCountdown";

export function DoctorDashboardPage() {
  const t = useT("doctor");
  const tc = useT("common");
  const lang = getAppLanguage();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "dashboard"],
    queryFn: () => apiFetch<DoctorDashboard>("GET", "/doctor/dashboard"),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const hasEmergency = data.open_referrals.some((r) => r.urgency === "EMERGENCY");

  return (
    <MotionPage>
      <PageHeader
        eyebrow={tc("roles.doctor")}
        tone={hasEmergency ? "danger" : "teal"}
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="glass-interactive">
              <Link to="/d/access">
                <KeyRound className="h-4 w-4" />
                <span>{t("nav.access")}</span>
              </Link>
            </Button>
            <Button asChild>
              <Link to="/d/review">
                <ClipboardCheck className="h-4 w-4" />
                <span>{t("dashboard.viewReviewQueue")}</span>
              </Link>
            </Button>
          </div>
        }
      />

      <MotionStagger>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MotionItem>
            <StatCard
              label={t("dashboard.kpiAppointments")}
              value={data.todays_appointments.length}
              icon={<Calendar className="h-5 w-5" />}
              tone="teal"
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("dashboard.kpiReferrals")}
              value={data.open_referrals.length}
              icon={<Inbox className="h-5 w-5" />}
              tone={hasEmergency ? "danger" : "amber"}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("dashboard.kpiReviews")}
              value={data.pending_reviews_count}
              icon={<ClipboardCheck className="h-5 w-5" />}
              tone={data.pending_reviews_count > 0 ? "amber" : "success"}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("dashboard.kpiGrants")}
              value={data.active_grants.length}
              icon={<ShieldCheck className="h-5 w-5" />}
              tone="default"
            />
          </MotionItem>
        </dl>
      </MotionStagger>

      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-start">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--border)]">
              <CardTitle className="flex items-center gap-2 font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                <Inbox className="h-5 w-5 text-[var(--primary)]" />
                <span>{t("dashboard.referralsHeading")}</span>
              </CardTitle>
              <StatusGlyph tone={hasEmergency ? "danger" : "amber"} active={data.open_referrals.length > 0} />
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {data.open_referrals.length === 0 ? (
                <EmptyState
                  title={t("dashboard.referralsEmpty")}
                  className="border-0 bg-transparent py-6 shadow-none"
                />
              ) : (
                data.open_referrals.map((ref) => (
                  <div
                    key={ref.id}
                    className="glass-card glass-interactive flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-[#F59E0B] p-3.5"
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
                      <Link to={`/d/referrals/${ref.id}`}>
                        <span>{t("dashboard.openPacket")}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--border)]">
              <CardTitle className="flex items-center gap-2 font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                <Calendar className="h-5 w-5 text-[var(--primary)]" />
                <span>{t("dashboard.appointmentsHeading")}</span>
              </CardTitle>
              <StatusGlyph tone="teal" active={data.todays_appointments.length > 0} />
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {data.todays_appointments.length === 0 ? (
                <EmptyState
                  title={t("dashboard.appointmentsEmpty")}
                  className="border-0 bg-transparent py-6 shadow-none"
                />
              ) : (
                data.todays_appointments.map((appt) => (
                  <div
                    key={appt.id}
                    className="glass-card glass-interactive flex flex-wrap items-center justify-between gap-2 p-3.5"
                  >
                    <div>
                      <p className="font-bold text-[var(--fg)]">{appt.patient_name}</p>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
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
        </div>

        <div className="space-y-6">
          <Card className="glass-spotlight">
            <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--border)]">
              <CardTitle className="flex items-center gap-2 font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                <ShieldCheck className="h-5 w-5 text-[var(--primary)]" />
                <span>{t("dashboard.grantsHeading")}</span>
              </CardTitle>
              <StatusGlyph tone="success" active={data.active_grants.length > 0} />
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {data.active_grants.length === 0 ? (
                <EmptyState
                  title={t("dashboard.grantsEmpty")}
                  className="border-0 bg-transparent py-6 shadow-none"
                />
              ) : (
                <div className="space-y-3">
                  {data.active_grants.map((grant) => (
                    <div
                      key={grant.id}
                      className="glass-card glass-interactive flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <div className="space-y-1.5">
                        <p className="font-bold text-[var(--fg)]">
                          {grant.patient_name ?? grant.patient_id}
                        </p>
                        <GrantCountdown expiresAt={grant.expires_at} />
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <Link to={`/d/patients/${grant.patient_id}`}>
                          <span>{t("dashboard.openPatient")}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-[var(--border)] pb-3">
              <CardTitle className="font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                {t("nav.dashboard")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2.5 pt-4">
              <Link
                to="/d/access"
                className="glass-card glass-interactive flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("nav.access")}</span>
                <KeyRound className="h-4 w-4 text-[var(--primary)]" />
              </Link>
              <Link
                to="/d/review"
                className="glass-card glass-interactive flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("nav.review")}</span>
                <ClipboardCheck className="h-4 w-4 text-[var(--primary)]" />
              </Link>
              <Link
                to="/d/availability"
                className="glass-card glass-interactive flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("nav.availability")}</span>
                <Calendar className="h-4 w-4 text-[var(--primary)]" />
              </Link>
              <Link
                to="/d/ashas"
                className="glass-card glass-interactive flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("nav.ashas")}</span>
                <ArrowRight className="h-4 w-4 text-[var(--primary)]" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </MotionPage>
  );
}
