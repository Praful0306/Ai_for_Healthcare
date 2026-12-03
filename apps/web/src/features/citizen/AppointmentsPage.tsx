import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import type { Appointment, Slot } from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function AppointmentsPage() {
  const t = useT("citizen");
  const tc = useT("common");
  const lang = getAppLanguage();
  const qc = useQueryClient();

  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [reschedTarget, setReschedTarget] = useState<Appointment | null>(null);
  const [reschedDate, setReschedDate] = useState(() =>
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  );

  const apptsQuery = useQuery({
    queryKey: ["citizen", "appointments"],
    queryFn: () => apiFetch<Appointment[]>("GET", "/me/appointments"),
  });

  const slotsQuery = useQuery({
    queryKey: ["citizen", "resched-slots", reschedTarget?.doctor_user_id, reschedDate],
    queryFn: () =>
      apiFetch<Slot[]>(
        "GET",
        `/doctors/${reschedTarget!.doctor_user_id}/slots?date=${encodeURIComponent(reschedDate)}`,
      ),
    enabled: Boolean(reschedTarget?.doctor_user_id && reschedDate),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<Appointment>("POST", `/appointments/${id}/cancel`, { reason: "Cancelled by citizen" }),
    onSuccess: () => {
      toast.success(t("appointments.cancelled"));
      setCancelTarget(null);
      void qc.invalidateQueries({ queryKey: ["citizen", "appointments"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const reschedMutation = useMutation({
    mutationFn: ({ id, slotStart }: { id: string; slotStart: string }) =>
      apiFetch<Appointment>("POST", `/appointments/${id}/reschedule`, {
        new_slot_start: slotStart,
      }),
    onSuccess: () => {
      toast.success(t("appointments.rescheduled"));
      setReschedTarget(null);
      void qc.invalidateQueries({ queryKey: ["citizen", "appointments"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  if (apptsQuery.isLoading) return <LoadingState />;
  if (apptsQuery.error) return <ErrorState error={apptsQuery.error} onRetry={apptsQuery.refetch} />;

  const items = apptsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("appointments.title")}
        subtitle={t("appointments.subtitle")}
        actions={
          <Button asChild size="sm">
            <Link to="/c/appointments/book">
              <CalendarPlus className="h-4 w-4" />
              <span>{t("bookDoctor")}</span>
            </Link>
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          title={t("appointments.empty")}
          action={
            <Button asChild>
              <Link to="/c/appointments/book">{t("bookDoctor")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((appt) => (
            <Card key={appt.id}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-base">{appt.doctor_name}</CardTitle>
                  <p className="text-xs text-[var(--muted)]">{appt.facility_name}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge
                    variant={
                      appt.status === "CANCELLED"
                        ? "destructive"
                        : appt.status === "CONFIRMED"
                          ? "success"
                          : "secondary"
                    }
                  >
                    {appt.status}
                  </Badge>
                  <Badge
                    variant={
                      appt.confirmation_status === "CONFIRMED_BY_PATIENT" ? "success" : "outline"
                    }
                  >
                    {appt.confirmation_status === "CONFIRMED_BY_PATIENT"
                      ? t("aiConfirmed")
                      : appt.confirmation_status === "PENDING"
                        ? t("aiPending")
                        : t("aiNoResponse")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--primary)]">
                    {fmtDateTime(appt.slot_start, lang)}
                  </p>
                  {appt.reason && <p className="text-xs text-[var(--muted)]">{appt.reason}</p>}
                </div>
                {appt.status !== "CANCELLED" && appt.status !== "COMPLETED" && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setReschedTarget(appt)}
                    >
                      {t("appointments.reschedule")}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setCancelTarget(appt)}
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
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        title={t("appointments.cancelTitle")}
        body={t("appointments.cancelBody")}
        confirmLabel={t("appointments.cancelConfirm")}
        destructive
        onConfirm={() => {
          if (cancelTarget) cancelMutation.mutate(cancelTarget.id);
        }}
      />

      <Dialog
        open={Boolean(reschedTarget)}
        onOpenChange={(open) => {
          if (!open) setReschedTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("appointments.rescheduleTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              type="date"
              value={reschedDate}
              onChange={(e) => setReschedDate(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              {(slotsQuery.data ?? [])
                .filter((s) => s.available)
                .map((slot) => (
                  <Button
                    key={slot.slot_start}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reschedMutation.isPending}
                    onClick={() => {
                      if (!reschedTarget) return;
                      reschedMutation.mutate({
                        id: reschedTarget.id,
                        slotStart: slot.slot_start,
                      });
                    }}
                  >
                    {fmtDateTime(slot.slot_start, lang)}
                  </Button>
                ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
