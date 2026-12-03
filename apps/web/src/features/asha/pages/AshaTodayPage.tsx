import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Send,
  Stethoscope,
  UserPlus,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import type { AshaToday, Task } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDate } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  MotionItem,
  MotionPage,
  MotionStagger,
  PageHeader,
  PulseBeacon,
  RiskBadge,
  SpotlightCard,
  StatCard,
  StatusGlyph,
  TelemetryRing,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AshaTodayPage() {
  const t = useT("asha");
  const tc = useT("common");
  const lang = getAppLanguage();
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["asha", "today"],
    queryFn: () => apiFetch<AshaToday>("GET", "/asha/today"),
  });

  const markDone = useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<Task>("PATCH", `/tasks/${taskId}`, { status: "DONE" }),
    onSuccess: () => {
      toast.success(t("today.taskDoneSuccess"));
      void qc.invalidateQueries({ queryKey: ["asha", "today"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const pendingTasks = data.tasks.filter((task) => task.status === "PENDING");
  const totalTasks = data.tasks.length;
  const donePct =
    totalTasks > 0 ? Math.round(((totalTasks - pendingTasks.length) / totalTasks) * 100) : 100;
  const highRiskLoad = Math.min(100, data.high_risk_patients.length * 22);

  return (
    <MotionPage>
      <PageHeader
        eyebrow={tc("roles.asha")}
        tone={data.high_risk_patients.length > 0 ? "amber" : "teal"}
        title={t("today.title")}
        subtitle={t("today.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {data.unread_notifications > 0 && (
              <Badge variant="warning" className="min-h-10 gap-2 px-3.5 text-xs font-bold">
                <BellRing className="h-3.5 w-3.5" />
                <span>{t("today.unreadAlerts", { count: data.unread_notifications })}</span>
              </Badge>
            )}
            <Button asChild variant="outline" className="glass-interactive">
              <Link to="/a/patients">{t("today.viewAllPatients")}</Link>
            </Button>
            <Button asChild>
              <Link to="/a/patients/new">
                <UserPlus className="h-4 w-4" />
                <span>{t("patients.registerCta")}</span>
              </Link>
            </Button>
          </div>
        }
      />

      <MotionStagger>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MotionItem>
            <StatCard
              label={t("today.kpiTasks")}
              value={pendingTasks.length}
              icon={<ClipboardCheck className="h-5 w-5" />}
              tone={pendingTasks.length > 0 ? "teal" : "success"}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("today.kpiHighRisk")}
              value={data.high_risk_patients.length}
              icon={<AlertTriangle className="h-5 w-5" />}
              tone={data.high_risk_patients.length > 0 ? "danger" : "success"}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("today.kpiReferrals")}
              value={data.recent_referrals.length}
              icon={<Send className="h-5 w-5" />}
              tone={data.recent_referrals.some((r) => r.urgency === "EMERGENCY") ? "danger" : "amber"}
            />
          </MotionItem>
          <MotionItem>
            <StatCard
              label={t("today.kpiAlerts")}
              value={data.unread_notifications}
              icon={<BellRing className="h-5 w-5" />}
              tone={data.unread_notifications > 0 ? "amber" : "default"}
            />
          </MotionItem>
        </dl>
      </MotionStagger>

      <SpotlightCard surface="glass" className="rounded-[22px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <PulseBeacon
              tone={data.high_risk_patients.length > 0 ? "amber" : "emerald"}
              label={tc("telemetry.liveRadar")}
            />
            <p className="font-display text-lg font-bold text-[var(--fg)]">{t("today.title")}</p>
            <p className="text-xs text-[var(--muted)]">{t("today.subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <TelemetryRing
              value={donePct}
              size={88}
              strokeWidth={8}
              tone="teal"
              label={tc("telemetry.completionRate")}
            />
            <TelemetryRing
              value={highRiskLoad}
              size={88}
              strokeWidth={8}
              tone={highRiskLoad >= 60 ? "danger" : "amber"}
              label={tc("telemetry.queueLoad")}
            />
          </div>
        </div>
      </SpotlightCard>

      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-start">
        <div className="space-y-6">
          <section aria-labelledby="tasks-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="tasks-heading"
                className="flex items-center gap-2 font-display text-lg font-bold tracking-wider uppercase text-[var(--sand)]"
              >
                <ClipboardCheck className="h-5 w-5 text-[var(--primary)]" />
                <span>{t("today.tasksHeading")}</span>
              </h2>
              <StatusGlyph tone={pendingTasks.length > 0 ? "amber" : "success"} active={pendingTasks.length > 0} />
            </div>

            {pendingTasks.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title={t("today.tasksEmpty")}
                hint={t("today.tasksEmptyHint")}
              />
            ) : (
              <MotionStagger className="space-y-3">
                {pendingTasks.map((task) => (
                  <MotionItem key={task.id}>
                    <Card className="glass-interactive overflow-hidden border-l-2 border-l-[var(--primary)]">
                      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={task.priority <= 1 ? "destructive" : "secondary"}>
                              {task.type.replace(/_/g, " ")}
                            </Badge>
                            <span className="text-xs font-semibold tracking-wider uppercase text-[var(--muted)] tabular-nums">
                              {t("today.dueDate", { date: fmtDate(task.due_date, lang) })}
                            </span>
                          </div>
                          <p className="text-base font-bold text-[var(--fg)]">{task.title}</p>
                          {task.patient_name && (
                            <Link
                              to={`/a/patients/${task.patient_id}`}
                              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                            >
                              <span>{task.patient_name}</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {task.patient_id && (
                            <Button asChild variant="outline" size="sm" className="glass-interactive">
                              <Link to={`/a/visit/${task.patient_id}`}>
                                <Stethoscope className="h-4 w-4" />
                                <span>{t("today.startVisit")}</span>
                              </Link>
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            disabled={markDone.isPending}
                            onClick={() => markDone.mutate(task.id)}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>{t("today.markDone")}</span>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </MotionItem>
                ))}
              </MotionStagger>
            )}
          </section>

          <section aria-labelledby="high-risk-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="high-risk-heading"
                className="flex items-center gap-2 font-display text-lg font-bold tracking-wider uppercase text-[var(--sand)]"
              >
                <AlertTriangle className="h-5 w-5 text-[#EA580C] dark:text-[#FB7185]" />
                <span>{t("today.highRiskHeading")}</span>
              </h2>
              <StatusGlyph tone="danger" active={data.high_risk_patients.length > 0} />
            </div>

            {data.high_risk_patients.length === 0 ? (
              <EmptyState title={t("today.highRiskEmpty")} />
            ) : (
              <MotionStagger className="grid gap-3 sm:grid-cols-2">
                {data.high_risk_patients.map((patient) => (
                  <MotionItem key={patient.id}>
                    <Card className="glass-interactive glass-spotlight h-full">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle>{patient.full_name}</CardTitle>
                          <RiskBadge level="HIGH" />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <p className="text-xs font-semibold text-[var(--muted)]">
                          <span className="font-mono text-[var(--sand)]">{patient.health_id}</span>
                          {patient.village_name ? ` · ${patient.village_name}` : ""}
                          {patient.is_pregnant && patient.gestation_weeks
                            ? ` · ${t("patients.pregnantWeeks", { weeks: patient.gestation_weeks })}`
                            : ""}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button asChild size="sm" className="flex-1">
                            <Link to={`/a/visit/${patient.id}`}>{t("today.startVisit")}</Link>
                          </Button>
                          <Button asChild size="sm" variant="outline" className="flex-1">
                            <Link to={`/a/patients/${patient.id}`}>{t("patients.openHub")}</Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </MotionItem>
                ))}
              </MotionStagger>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="referrals-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="referrals-heading"
                className="flex items-center gap-2 font-display text-lg font-bold tracking-wider uppercase text-[var(--sand)]"
              >
                <Send className="h-5 w-5 text-[var(--primary)]" />
                <span>{t("today.referralsHeading")}</span>
              </h2>
              <Button asChild variant="ghost" size="sm">
                <Link to="/a/referrals">
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            {data.recent_referrals.length === 0 ? (
              <EmptyState title={t("today.referralsEmpty")} />
            ) : (
              <MotionStagger className="space-y-3">
                {data.recent_referrals.map((ref) => (
                  <MotionItem key={ref.id}>
                    <Card className="glass-interactive">
                      <CardContent className="space-y-2.5 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-base font-bold text-[var(--fg)]">
                            {ref.patient_name} → {ref.to_facility_name}
                          </p>
                          <Badge variant={ref.urgency === "EMERGENCY" ? "destructive" : "warning"}>
                            {t(`wizard.urgencies.${ref.urgency}`)}
                          </Badge>
                        </div>
                        <p className="text-sm text-[var(--muted)]">{ref.reason_text}</p>
                        <div className="flex items-center justify-between pt-1">
                          <Badge variant="outline">{t(`referrals.statuses.${ref.status}`)}</Badge>
                          <Link
                            to={`/a/patients/${ref.patient_id}`}
                            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--primary)] hover:underline"
                          >
                            <span>{t("patients.openHub")}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  </MotionItem>
                ))}
              </MotionStagger>
            )}
          </section>

          <Card className="glass-spotlight">
            <CardHeader className="pb-2">
              <CardTitle className="font-display text-lg tracking-wider uppercase text-[var(--sand)]">
                {t("today.viewAllPatients")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              <Link
                to="/a/patients"
                className="morphism-clay-btn flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("nav.patients")}</span>
                <ArrowRight className="h-4 w-4 text-[var(--primary)]" />
              </Link>
              <Link
                to="/a/patients/new"
                className="morphism-clay-btn flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("patients.registerCta")}</span>
                <UserPlus className="h-4 w-4 text-[var(--primary)]" />
              </Link>
              <Link
                to="/a/referrals"
                className="morphism-clay-btn flex items-center justify-between gap-2 p-3.5 text-sm font-semibold text-[var(--fg)]"
              >
                <span>{t("nav.referrals")}</span>
                <Send className="h-4 w-4 text-[var(--primary)]" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </MotionPage>
  );
}
