import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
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
  MotionItem,
  MotionPage,
  MotionStagger,
  PageHeader,
  PulseBeacon,
  SpotlightCard,
  StatusGlyph,
  TelemetryRing,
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
    <MotionPage>
      <PageHeader
        eyebrow={tc("roles.citizen")}
        tone="teal"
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

      {patient && (
        <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr] lg:items-stretch">
          <HealthIdCard patient={patient} />
          <SpotlightCard
            surface="glass"
            className="flex flex-col justify-between rounded-[22px] p-5"
          >
            <div className="flex items-center justify-between">
              <PulseBeacon tone="emerald" label={tc("telemetry.liveRadar")} />
              <StatusGlyph tone="teal" active />
            </div>
            <div className="my-4 flex items-center justify-around gap-4">
              <TelemetryRing
                value={upcoming ? 100 : 85}
                size={92}
                strokeWidth={8}
                tone="cyan"
                label={tc("telemetry.completionRate")}
              />
              <TelemetryRing
                value={96}
                size={92}
                strokeWidth={8}
                tone="amber"
                label={tc("telemetry.voiceReadiness")}
              />
            </div>
            <Button asChild variant="accent" size="sm" className="w-full">
              <Link to="/c/assistant">
                <MessageSquareHeart className="h-4 w-4" />
                <span>{t("talkAssistant")}</span>
              </Link>
            </Button>
          </SpotlightCard>
        </div>
      )}

      <MotionStagger className="grid gap-4 md:grid-cols-2">
        <MotionItem>
          <Card className="glass-spotlight h-full">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                {t("nextAppointment")}
              </CardTitle>
              {upcoming ? (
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
              ) : (
                <StatusGlyph tone="teal" active={false} />
              )}
            </CardHeader>
            <CardContent>
              {upcoming ? (
                <div className="space-y-2.5">
                  <p className="text-base font-bold text-[var(--fg)]">{upcoming.doctor_name}</p>
                  <p className="text-sm text-[var(--muted)]">{upcoming.facility_name}</p>
                  <p className="text-sm font-semibold text-[var(--primary)] tabular-nums">
                    {fmtDateTime(upcoming.slot_start, lang)}
                  </p>
                  <div className="pt-1">
                    <Button asChild variant="outline" size="sm" className="glass-interactive">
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
        </MotionItem>

        <MotionItem>
          <Card className="glass-interactive h-full">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                {t("assignedAsha")}
              </CardTitle>
              <StatusGlyph tone={assignedAsha ? "success" : "amber"} active={Boolean(assignedAsha)} />
            </CardHeader>
            <CardContent>
              {assignedAsha ? (
                <div className="space-y-2.5">
                  <p className="text-base font-bold text-[var(--fg)]">{assignedAsha.full_name}</p>
                  <p className="inline-block rounded-md border border-[var(--border)] bg-[var(--rail)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--primary)]">
                    {assignedAsha.public_code}
                  </p>
                  {assignedAsha.phone_masked && (
                    <p className="flex items-center gap-1.5 text-sm text-[var(--muted)]">
                      <Phone className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>{assignedAsha.phone_masked}</span>
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[var(--muted)]">{t("noAsha")}</p>
              )}
            </CardContent>
          </Card>
        </MotionItem>
      </MotionStagger>

      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-wider uppercase text-[var(--sand)]">
          {t("quickActions")}
        </h2>
        <MotionStagger className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MotionItem>
            <Link
              to="/c/appointments/book"
              className="morphism-clay-btn flex h-full min-h-[4.5rem] items-center justify-between gap-3 p-4"
            >
              <span className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--primary)]/25 bg-[var(--primary)]/12 text-[var(--primary)]">
                  <CalendarPlus className="h-4 w-4" />
                </span>
                <span className="font-semibold text-[var(--fg)]">{t("bookDoctor")}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
            </Link>
          </MotionItem>
          <MotionItem>
            <Link
              to="/c/check"
              className="morphism-clay-btn flex h-full min-h-[4.5rem] items-center justify-between gap-3 p-4"
            >
              <span className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#DC2626]/30 bg-[#DC2626]/12 text-[#DC2626] dark:text-[#F87171]">
                  <HeartPulse className="h-4 w-4" />
                </span>
                <span className="font-semibold text-[var(--fg)]">{t("symptomCheck")}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
            </Link>
          </MotionItem>
          <MotionItem>
            <Link
              to="/c/share"
              className="morphism-clay-btn flex h-full min-h-[4.5rem] items-center justify-between gap-3 p-4"
            >
              <span className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#DDB371]/35 bg-[#DDB371]/12 text-[#9C6216] dark:text-[#DDB371]">
                  <Share2 className="h-4 w-4" />
                </span>
                <span className="font-semibold text-[var(--fg)]">{t("shareCode")}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
            </Link>
          </MotionItem>
          <MotionItem>
            <Link
              to="/c/assistant"
              className="morphism-clay-btn flex h-full min-h-[4.5rem] items-center justify-between gap-3 p-4"
            >
              <span className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#16A34A]/30 bg-[#16A34A]/12 text-[#16A34A] dark:text-[#34D399]">
                  <MessageSquareHeart className="h-4 w-4" />
                </span>
                <span className="font-semibold text-[var(--fg)]">{t("talkAssistant")}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
            </Link>
          </MotionItem>
        </MotionStagger>
      </div>

      <div className="flex justify-start pb-10 lg:pb-2">
        <Button asChild variant="outline" size="sm" className="glass-interactive">
          <Link to="/c/vitals">
            <Activity className="h-4 w-4" />
            <span>{tc("nav.vitals")}</span>
          </Link>
        </Button>
      </div>
    </MotionPage>
  );
}
