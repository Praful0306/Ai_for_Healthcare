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
import { ErrorState, LoadingState, PageHeader, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export function AdminOverviewPage() {
  const t = useT("admin");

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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/doctors">{t("overview.quickPending")}</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/admin/voice">{t("overview.quickVoice")}</Link>
            </Button>
          </>
        }
      />

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("overview.patients")}
          value={data.total_patients}
          icon={<Users className="h-5 w-5" />}
          tone="teal"
        />
        <StatCard
          label={t("overview.ashas")}
          value={data.total_ashas}
          icon={<HeartHandshake className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label={t("overview.approvedDoctors")}
          value={data.approved_doctors}
          icon={<Stethoscope className="h-5 w-5" />}
          tone="teal"
        />
        <StatCard
          label={t("overview.pendingDoctors")}
          value={data.pending_doctors}
          icon={<UserCheck className="h-5 w-5" />}
          tone={data.pending_doctors > 0 ? "amber" : "default"}
        />
        <StatCard
          label={t("overview.activeGrants")}
          value={data.active_grants}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <StatCard
          label={t("overview.openReferrals")}
          value={data.open_referrals}
          icon={<Activity className="h-5 w-5" />}
          tone="amber"
        />
        <StatCard
          label={t("overview.appointmentsToday")}
          value={data.appointments_today}
          icon={<CalendarCheck className="h-5 w-5" />}
        />
        <StatCard
          label={t("overview.voiceBudget")}
          value={`${data.voice_minutes_used}/${data.voice_minutes_cap}`}
          icon={<PhoneCall className="h-5 w-5" />}
          tone={voicePct >= 80 ? "danger" : "teal"}
        />
      </dl>

      <Card>
        <CardHeader>
          <CardTitle>{t("overview.voiceBudget")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Progress value={voicePct} />
          <p className="text-xs text-[var(--muted)] tabular-nums">
            {`${data.voice_minutes_used} / ${data.voice_minutes_cap} (${voicePct}%)`}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
