import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CalendarCheck,
  HeartHandshake,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from "lucide-react";
import type { AdminOverview } from "@contracts";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import {
  ErrorState,
  LoadingState,
  MotionItem,
  MotionPage,
  MotionStagger,
  PageHeader,
  PulseBeacon,
  SpotlightCard,
  StatCard,
  StatusGlyph,
  TelemetryRing,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export function AdminOverviewPage() {
  const t = useT("admin");
  const tc = useT("common");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => apiFetch<AdminOverview>("GET", "/admin/overview"),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const voicePct =
    data.voice_minutes_cap > 0
      ? Math.min(100, Math.round((data.voice_minutes_used / data.voice_minutes_cap) * 100))
      : 0;
  const doctorTotal = data.approved_doctors + data.pending_doctors;
  const doctorVerifiedPct =
    doctorTotal > 0 ? Math.round((data.approved_doctors / doctorTotal) * 100) : 100;

  return (
    <MotionPage>
      <PageHeader
        eyebrow={tc("roles.admin")}
        tone={data.pending_doctors > 0 ? "amber" : "teal"}
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="glass-interactive">
              <Link to="/admin/doctors">{t("overview.quickPending")}</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/admin/voice">{t("overview.quickVoice")}</Link>
            </Button>
          </>
        }
      />

      <MotionStagger>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MotionItem>
            <StatCard
              label={t("overview.patients")}
              value={data.total_patients}
              icon={<Users className="h-5 w-5" />}
              tone="teal"
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.ashas")}
              value={data.total_ashas}
              icon={<HeartHandshake className="h-5 w-5" />}
              tone="success"
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.approvedDoctors")}
              value={data.approved_doctors}
              icon={<Stethoscope className="h-5 w-5" />}
              tone="teal"
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.pendingDoctors")}
              value={data.pending_doctors}
              icon={<UserCheck className="h-5 w-5" />}
              tone={data.pending_doctors > 0 ? "amber" : "default"}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.activeGrants")}
              value={data.active_grants}
              icon={<ShieldCheck className="h-5 w-5" />}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.openReferrals")}
              value={data.open_referrals}
              icon={<Activity className="h-5 w-5" />}
              tone="amber"
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.appointmentsToday")}
              value={data.appointments_today}
              icon={<CalendarCheck className="h-5 w-5" />}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("overview.voiceBudget")}
              value={`${data.voice_minutes_used}/${data.voice_minutes_cap}`}
              icon={<PhoneCall className="h-5 w-5" />}
              tone={voicePct >= 80 ? "danger" : "teal"}
            />
          </MotionItem>
        </dl>
      </MotionStagger>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="glass-spotlight">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="font-display text-lg tracking-wider uppercase text-[var(--sand)]">
              {t("overview.voiceBudget")}
            </CardTitle>
            <StatusGlyph tone={voicePct >= 80 ? "danger" : "teal"} />
          </CardHeader>
          <CardContent className="space-y-3">
            <Progress value={voicePct} />
            <p className="text-xs font-semibold text-[var(--muted)] tabular-nums">
              {`${data.voice_minutes_used} / ${data.voice_minutes_cap} (${voicePct}%)`}
            </p>
          </CardContent>
        </Card>

        <SpotlightCard surface="glass" className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] p-5">
          <div className="space-y-1">
            <PulseBeacon tone="cyan" label={tc("telemetry.liveRadar")} />
            <p className="font-display text-base font-bold text-[var(--fg)]">{t("title")}</p>
            <p className="text-xs text-[var(--muted)]">{t("subtitle")}</p>
          </div>
          <div className="flex items-center gap-6">
            <TelemetryRing
              value={doctorVerifiedPct}
              size={88}
              strokeWidth={8}
              tone="emerald"
              label={tc("telemetry.verificationRate")}
            />
            <TelemetryRing
              value={voicePct}
              size={88}
              strokeWidth={8}
              tone={voicePct >= 80 ? "danger" : "amber"}
              label={tc("telemetry.voiceReadiness")}
            />
          </div>
        </SpotlightCard>
      </div>
    </MotionPage>
  );
}
