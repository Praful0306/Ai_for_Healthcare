import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CalendarPlus,
  CheckCircle2,
  Clock,
  HeartPulse,
  MessageSquareHeart,
  Phone,
  Share2,
} from "lucide-react";
import type { Appointment } from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import {
  EmptyState,
  ErrorState,
  HealthIdCard,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

export function CitizenHomePage() {
  const t = useT("citizen");
  const tc = useT("common");
  const lang = getAppLanguage();
  const { patient, summary, isLoading, error, refetch } = useSelfPatient();

  const apptsQuery = useQuery({
    queryKey: ["citizen", "appointments"],
    queryFn: () => apiFetch<Appointment[]>("GET", "/me/appointments"),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const upcoming = (apptsQuery.data ?? [])
    .filter((a) => a.status !== "CANCELLED" && a.status !== "COMPLETED")
    .sort((a, b) => new Date(a.slot_start).getTime() - new Date(b.slot_start).getTime())[0];

  const assignedAsha = summary?.assigned_asha ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Button asChild size="sm">
            <Link to="/c/appointments/book">
              <CalendarPlus className="h-4 w-4" />
              <span>{t("bookDoctor")}</span>
            </Link>
          </Button>
        }
      />

      {patient && <HealthIdCard patient={patient} />}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>{t("nextAppointment")}</CardTitle>
            {upcoming && (
              <Badge
                variant={
                  upcoming.confirmation_status === "CONFIRMED_BY_PATIENT"
                    ? "success"
                    : "warning"
                }
              >
                {upcoming.confirmation_status === "CONFIRMED_BY_PATIENT" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                <span>
                  {upcoming.confirmation_status === "CONFIRMED_BY_PATIENT"
                    ? t("aiConfirmed")
                    : upcoming.confirmation_status === "PENDING"
                      ? t("aiPending")
                      : t("aiNoResponse")}
                </span>
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            {upcoming ? (
              <div className="space-y-2">
                <p className="text-base font-bold text-[var(--fg)]">{upcoming.doctor_name}</p>
                <p className="text-sm text-[var(--muted)]">{upcoming.facility_name}</p>
                <p className="text-sm font-semibold text-[var(--primary)]">
                  {fmtDateTime(upcoming.slot_start, lang)}
                </p>
                <div className="pt-1">
                  <Button asChild variant="outline" size="sm">
                    <Link to="/c/appointments">{tc("nav.appointments")}</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState
                title={t("noUpcoming")}
                action={
                  <Button asChild size="sm">
                    <Link to="/c/appointments/book">{t("bookDoctor")}</Link>
                  </Button>
                }
                className="border-0 bg-transparent p-4 shadow-none"
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("assignedAsha")}</CardTitle>
          </CardHeader>
          <CardContent>
            {assignedAsha ? (
              <div className="space-y-2">
                <p className="text-base font-bold text-[var(--fg)]">{assignedAsha.full_name}</p>
                <p className="font-mono text-xs font-semibold text-[var(--primary)]">
                  {assignedAsha.public_code}
                </p>
                {assignedAsha.phone_masked && (
                  <p className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)]">
                    <Phone className="h-3.5 w-3.5" />
                    <span>{assignedAsha.phone_masked}</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">{t("noAsha")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold uppercase tracking-wider text-[var(--fg)]">
          {t("quickActions")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/c/appointments/book"
            className="glass-card flex min-h-16 items-center gap-3 p-4 transition-colors hover:border-[var(--primary)]"
          >
            <CalendarPlus className="h-5 w-5 shrink-0 text-[var(--primary)]" />
            <span className="font-semibold text-[var(--fg)]">{t("bookDoctor")}</span>
          </Link>
          <Link
            to="/c/check"
            className="glass-card flex min-h-16 items-center gap-3 p-4 transition-colors hover:border-[var(--primary)]"
          >
            <HeartPulse className="h-5 w-5 shrink-0 text-[#DC2626]" />
            <span className="font-semibold text-[var(--fg)]">{t("symptomCheck")}</span>
          </Link>
          <Link
            to="/c/share"
            className="glass-card flex min-h-16 items-center gap-3 p-4 transition-colors hover:border-[var(--primary)]"
          >
            <Share2 className="h-5 w-5 shrink-0 text-[#F59E0B]" />
            <span className="font-semibold text-[var(--fg)]">{t("shareCode")}</span>
          </Link>
          <Link
            to="/c/assistant"
            className="glass-card flex min-h-16 items-center gap-3 p-4 transition-colors hover:border-[var(--primary)]"
          >
            <MessageSquareHeart className="h-5 w-5 shrink-0 text-[#4338CA]" />
            <span className="font-semibold text-[var(--fg)]">{t("talkAssistant")}</span>
          </Link>
        </div>
      </div>

      <div className="flex justify-end">
        <Button asChild variant="outline" size="sm">
          <Link to="/c/vitals">
            <Activity className="h-4 w-4" />
            <span>{tc("nav.vitals")}</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}
