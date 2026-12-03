import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
  Appointment,
  AppointmentMode,
  BookAppointmentRequest,
  DoctorPublic,
  Slot,
} from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

export function BookDoctorPage() {
  const t = useT("citizen");
  const tc = useT("common");
  const lang = getAppLanguage();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { patient } = useSelfPatient();

  const [practiceFilter, setPracticeFilter] = useState("ALL");
  const [langFilter, setLangFilter] = useState("ALL");
  const [selectedDoctor, setSelectedDoctor] = useState<DoctorPublic | null>(null);
  const [date, setDate] = useState(() =>
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  );
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [mode, setMode] = useState<AppointmentMode>("IN_PERSON");
  const [reason, setReason] = useState("");

  const doctorsQuery = useQuery({
    queryKey: ["citizen", "doctors", practiceFilter, langFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (practiceFilter !== "ALL") qs.set("practice_type", practiceFilter);
      if (langFilter !== "ALL") qs.set("language", langFilter);
      const q = qs.toString();
      return apiFetch<DoctorPublic[]>("GET", `/doctors${q ? `?${q}` : ""}`);
    },
  });

  const slotsQuery = useQuery({
    queryKey: ["citizen", "slots", selectedDoctor?.user_id, date],
    queryFn: () =>
      apiFetch<Slot[]>(
        "GET",
        `/doctors/${selectedDoctor!.user_id}/slots?date=${encodeURIComponent(date)}`,
      ),
    enabled: Boolean(selectedDoctor?.user_id && date),
  });

  const bookMutation = useMutation({
    mutationFn: (payload: BookAppointmentRequest) =>
      apiFetch<Appointment>("POST", "/appointments", payload),
    onSuccess: () => {
      toast.success(t("book.booked"));
      void qc.invalidateQueries({ queryKey: ["citizen", "appointments"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      navigate("/c/appointments");
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.code === "SLOT_TAKEN") {
        toast.error(t("book.slotTaken"));
        setSelectedSlot(null);
        void slotsQuery.refetch();
      } else {
        toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
      }
    },
  });

  if (doctorsQuery.isLoading) return <LoadingState />;
  if (doctorsQuery.error) return <ErrorState error={doctorsQuery.error} onRetry={doctorsQuery.refetch} />;

  const doctors = doctorsQuery.data ?? [];
  const slots = (slotsQuery.data ?? []).filter((s) => s.available);

  return (
    <div className="space-y-6">
      <PageHeader title={t("book.title")} subtitle={t("book.subtitle")} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t("book.filterPractice")}</Label>
          <Select value={practiceFilter} onValueChange={setPracticeFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("book.all")}</SelectItem>
              <SelectItem value="GOVT">{t("book.govt")}</SelectItem>
              <SelectItem value="PRIVATE">{t("book.private")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("book.filterLanguage")}</Label>
          <Select value={langFilter} onValueChange={setLangFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("book.all")}</SelectItem>
              <SelectItem value="kn">{"ಕನ್ನಡ"}</SelectItem>
              <SelectItem value="hi">{"हिन्दी"}</SelectItem>
              <SelectItem value="en">{"English"}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {doctors.map((doc) => {
          const active = selectedDoctor?.user_id === doc.user_id;
          return (
            <button
              key={doc.user_id}
              type="button"
              onClick={() => {
                setSelectedDoctor(doc);
                setSelectedSlot(null);
              }}
              className={cn(
                "glass-card flex flex-col items-start gap-2 border-2 p-4 text-left transition-all cursor-pointer",
                active ? "border-[var(--primary)] bg-[var(--primary)]/10" : "border-[var(--border)]",
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-base font-bold text-[var(--fg)]">{doc.full_name}</span>
                <Badge variant="secondary">{doc.practice_type}</Badge>
              </div>
              <p className="text-sm text-[var(--muted)]">
                {doc.specialization} · {doc.qualification}
              </p>
              <p className="text-xs text-[var(--primary)] font-semibold">{doc.facility_name}</p>
            </button>
          );
        })}
      </div>

      {selectedDoctor && (
        <Card>
          <CardHeader>
            <CardTitle>
              {selectedDoctor.full_name} — {t("book.slots")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="book-date">{t("book.pickDate")}</Label>
                <Input
                  id="book-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedSlot(null);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t("book.mode")}</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as AppointmentMode)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="IN_PERSON">{t("book.inPerson")}</SelectItem>
                    <SelectItem value="TELECONSULT">{t("book.teleconsult")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {slotsQuery.isLoading ? (
              <LoadingState />
            ) : slots.length === 0 ? (
              <EmptyState title={t("book.noSlots")} />
            ) : (
              <div className="flex flex-wrap gap-2">
                {slots.map((slot) => (
                  <button
                    key={slot.slot_start}
                    type="button"
                    onClick={() => setSelectedSlot(slot.slot_start)}
                    className={cn(
                      "min-h-12 rounded-[10px] border px-4 py-2 text-sm font-semibold tabular-nums transition-colors cursor-pointer",
                      selectedSlot === slot.slot_start
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
                        : "border-[var(--border)] bg-[var(--card-solid)] text-[var(--fg)]",
                    )}
                  >
                    {fmtDateTime(slot.slot_start, lang)}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="book-reason">{t("book.reason")}</Label>
              <Input
                id="book-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <Button
              type="button"
              disabled={!patient || !selectedSlot || bookMutation.isPending}
              onClick={() => {
                if (!patient || !selectedSlot) return;
                bookMutation.mutate({
                  patient_id: patient.id,
                  doctor_user_id: selectedDoctor.user_id,
                  slot_start: selectedSlot,
                  mode,
                  reason: reason.trim() || null,
                });
              }}
            >
              {t("book.confirmBook")}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
