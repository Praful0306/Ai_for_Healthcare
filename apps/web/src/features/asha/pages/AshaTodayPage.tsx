import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BellRing, CheckCircle2, ClipboardCheck, Send, Stethoscope } from "lucide-react";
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
  PageHeader,
  RiskBadge,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AshaTodayPage() {
  const t = useT("asha");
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("today.title")}
        subtitle={t("today.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {data.unread_notifications > 0 && (
              <Badge variant="warning" className="min-h-10 px-3 text-sm">
                <BellRing className="h-4 w-4" />
                <span>{t("today.unreadAlerts", { count: data.unread_notifications })}</span>
              </Badge>
            )}
            <Button asChild variant="outline">
              <Link to="/a/patients">{t("today.viewAllPatients")}</Link>
            </Button>
          </div>
        }
      />

      <section aria-labelledby="tasks-heading" className="space-y-3">
        <h2 id="tasks-heading" className="flex items-center gap-2 text-lg font-bold text-[var(--fg)]">
          <ClipboardCheck className="h-5 w-5 text-[var(--primary)]" />
          <span>{t("today.tasksHeading")}</span>
        </h2>

        {pendingTasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            title={t("today.tasksEmpty")}
            hint={t("today.tasksEmptyHint")}
          />
        ) : (
          <div className="space-y-3">
            {pendingTasks.map((task) => (
              <Card key={task.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={task.priority <= 1 ? "destructive" : "secondary"}>
                        {task.type.replace(/_/g, " ")}
                      </Badge>
                      <span className="text-sm font-medium text-[var(--muted)]">
                        {t("today.dueDate", { date: fmtDate(task.due_date, lang) })}
                      </span>
                    </div>
                    <p className="text-base font-bold text-[var(--fg)]">{task.title}</p>
                    {task.patient_name && (
                      <Link
                        to={`/a/patients/${task.patient_id}`}
                        className="inline-block text-sm font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                      >
                        {task.patient_name}
                      </Link>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {task.patient_id && (
                      <Button asChild variant="outline">
                        <Link to={`/a/visit/${task.patient_id}`}>
                          <Stethoscope className="h-4 w-4" />
                          <span>{t("today.startVisit")}</span>
                        </Link>
                      </Button>
                    )}
                    <Button
                      type="button"
                      disabled={markDone.isPending}
                      onClick={() => markDone.mutate(task.id)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{t("today.markDone")}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="high-risk-heading" className="space-y-3">
        <h2 id="high-risk-heading" className="flex items-center gap-2 text-lg font-bold text-[var(--fg)]">
          <AlertTriangle className="h-5 w-5 text-[#EA580C]" />
          <span>{t("today.highRiskHeading")}</span>
        </h2>

        {data.high_risk_patients.length === 0 ? (
          <EmptyState title={t("today.highRiskEmpty")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.high_risk_patients.map((patient) => (
              <Card key={patient.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle>{patient.full_name}</CardTitle>
                    <RiskBadge level="HIGH" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-[var(--muted)]">
                    {patient.health_id} · {patient.village_name ?? ""}
                    {patient.is_pregnant && patient.gestation_weeks
                      ? ` · ${t("patients.pregnantWeeks", { weeks: patient.gestation_weeks })}`
                      : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild className="flex-1">
                      <Link to={`/a/visit/${patient.id}`}>{t("today.startVisit")}</Link>
                    </Button>
                    <Button asChild variant="outline" className="flex-1">
                      <Link to={`/a/patients/${patient.id}`}>{t("patients.openHub")}</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="referrals-heading" className="space-y-3">
        <h2 id="referrals-heading" className="flex items-center gap-2 text-lg font-bold text-[var(--fg)]">
          <Send className="h-5 w-5 text-[var(--primary)]" />
          <span>{t("today.referralsHeading")}</span>
        </h2>

        {data.recent_referrals.length === 0 ? (
          <EmptyState title={t("today.referralsEmpty")} />
        ) : (
          <div className="space-y-3">
            {data.recent_referrals.map((ref) => (
              <Card key={ref.id}>
                <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-base font-bold text-[var(--fg)]">
                      {ref.patient_name} → {ref.to_facility_name}
                    </p>
                    <p className="text-sm text-[var(--muted)]">{ref.reason_text}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={ref.urgency === "EMERGENCY" ? "destructive" : "warning"}>
                      {t(`wizard.urgencies.${ref.urgency}`)}
                    </Badge>
                    <Badge variant="outline">{t(`referrals.statuses.${ref.status}`)}</Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
