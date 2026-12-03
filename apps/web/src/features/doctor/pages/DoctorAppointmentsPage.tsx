import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar } from "lucide-react";
import { toast } from "sonner";
import type { Appointment, AppointmentStatusUpdate } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DoctorAppointmentsPage() {
  const t = useT("doctor");
  const lang = getAppLanguage();
  const queryClient = useQueryClient();

  const [targetDate, setTargetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cancelId, setCancelId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "appointments", targetDate],
    queryFn: () =>
      apiFetch<Appointment[]>("GET", `/doctor/appointments?date=${encodeURIComponent(targetDate)}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatusUpdate["status"] }) =>
      apiFetch<Appointment>("PATCH", `/appointments/${id}`, { status }),
    onSuccess: () => {
      toast.success(t("appointments.updatedToast"));
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => apiFetch<Appointment>("POST", `/appointments/${id}/cancel`, {}),
    onSuccess: () => {
      toast.success(t("appointments.cancelledToast"));
      setCancelId(null);
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("appointments.title")}
        subtitle={t("appointments.subtitle")}
        actions={
          <div className="flex items-center gap-2">
            <Label htmlFor="doc-appt-date" className="text-xs font-semibold">
              {t("appointments.dateLabel")}
            </Label>
            <Input
              id="doc-appt-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-44"
            />
          </div>
        }
      />

      {!data || data.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-6 w-6" />}
          title={t("appointments.emptyTitle")}
          hint={t("appointments.emptyHint")}
        />
      ) : (
        <div className="grid gap-3">
          {data.map((appt) => (
            <Card key={appt.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[var(--fg)]">
                      {appt.patient_name}
                    </span>
                    <Badge variant="outline">{t(`appointments.statuses.${appt.status}`)}</Badge>
                    <Badge variant="secondary">{t(`appointments.modes.${appt.mode}`)}</Badge>
                  </div>
                  <p className="text-sm font-semibold text-[var(--primary)]">
                    {fmtDateTime(appt.slot_start, lang)}
                  </p>
                  {appt.reason && <p className="text-xs text-[var(--muted)]">{appt.reason}</p>}
                </div>

                {appt.status !== "CANCELLED" && appt.status !== "COMPLETED" && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: appt.id, status: "CHECKED_IN" })
                      }
                    >
                      {t("appointments.checkIn")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: appt.id, status: "COMPLETED" })
                      }
                    >
                      {t("appointments.complete")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: appt.id, status: "NO_SHOW" })}
                    >
                      {t("appointments.noShow")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => setCancelId(appt.id)}
                    >
                      {t("appointments.cancel")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelId)}
        onOpenChange={(open) => !open && setCancelId(null)}
        title={t("appointments.cancel")}
        body={t("appointments.cancelConfirm")}
        confirmLabel={t("appointments.cancel")}
        destructive
        onConfirm={() => {
          if (cancelId) cancelMutation.mutate(cancelId);
        }}
      />
    </div>
  );
}
