import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Plus, ShieldCheck, Stethoscope } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  OBSERVATION_CODES,
  OBSERVATION_UNITS,
  type ConsultationAshaView,
  type Observation,
  type ObservationCode,
  type ObservationInput,
  type PatientSummary,
} from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  ErrorState,
  HealthIdCard,
  LoadingState,
  PageHeader,
  RiskBadge,
  VitalsChart,
} from "@/components/common";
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

function toAshaConsultation(item: PatientSummary["recent_consultations"][number]): ConsultationAshaView {
  return {
    id: item.id,
    patient_id: item.patient_id,
    doctor_name: item.doctor_name,
    diagnosis_text: item.diagnosis_text,
    advice_for_asha: item.advice_for_asha,
    follow_up_date: item.follow_up_date,
    prescription: item.prescription,
    signed_at: item.signed_at,
  };
}

export function AshaPatientHubPage() {
  const { patientId = "" } = useParams();
  const t = useT("asha");
  const lang = getAppLanguage();
  const qc = useQueryClient();

  const [vitalCode, setVitalCode] = useState<ObservationCode>("bp_systolic");
  const [vitalValue, setVitalValue] = useState("");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["asha", "patient-summary", patientId],
    queryFn: () => apiFetch<PatientSummary>("GET", `/patients/${patientId}/summary`),
    enabled: Boolean(patientId),
  });

  const addVitalMutation = useMutation({
    mutationFn: (inputs: ObservationInput[]) =>
      apiFetch<Observation[]>("POST", `/patients/${patientId}/observations`, inputs),
    onSuccess: () => {
      toast.success(t("hub.vitalSaved"));
      setVitalValue("");
      void qc.invalidateQueries({ queryKey: ["asha", "patient-summary", patientId] });
    },
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const { patient } = data;
  const ashaConsultations = data.recent_consultations.map(toAshaConsultation);

  const handleAddVital = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(vitalValue);
    if (!vitalValue.trim() || Number.isNaN(num)) return;
    addVitalMutation.mutate([
      {
        code: vitalCode,
        value_num: num,
        unit: OBSERVATION_UNITS[vitalCode],
        source: "MANUAL",
      },
    ]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={patient.full_name}
        subtitle={`${patient.health_id} · ${patient.village_name ?? ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to={`/a/visit/${patient.id}`}>
                <Stethoscope className="h-4 w-4" />
                <span>{t("hub.startVisit")}</span>
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={`/a/access-code/${patient.id}`}>
                <ShieldCheck className="h-4 w-4" />
                <span>{t("hub.generateCode")}</span>
              </Link>
            </Button>
          </div>
        }
      />

      <HealthIdCard patient={patient} />

      <Card>
        <CardHeader>
          <CardTitle>{t("hub.quickVitalsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddVital} className="grid gap-3 sm:grid-cols-[1fr_140px_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label>{t("hub.vitalCode")}</Label>
              <Select value={vitalCode} onValueChange={(v) => setVitalCode(v as ObservationCode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OBSERVATION_CODES.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code.replace(/_/g, " ")} ({OBSERVATION_UNITS[code]})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quick-vital-val">{t("hub.vitalValue")}</Label>
              <Input
                id="quick-vital-val"
                type="number"
                step="0.1"
                value={vitalValue}
                onChange={(e) => setVitalValue(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={addVitalMutation.isPending}>
              <Plus className="h-4 w-4" />
              <span>{t("hub.quickVitalsCta")}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("hub.latestVitals")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.latest_vitals.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">{t("hub.noVitals")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {data.latest_vitals.slice(-6).map((obs) => (
                  <div
                    key={obs.id}
                    className="rounded-[10px] border border-[var(--border)] p-3"
                  >
                    <p className="text-xs font-bold uppercase text-[var(--muted)]">
                      {obs.code.replace(/_/g, " ")}
                    </p>
                    <p className="font-mono text-xl font-bold text-[var(--fg)] tabular-nums">
                      {obs.value_num ?? obs.value_text} {obs.unit}
                    </p>
                    <p className="text-xs text-[var(--muted)]">{fmtDate(obs.observed_at, lang)}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("hub.medicalProfile")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="font-bold text-[var(--muted)]">{t("hub.allergies")}</p>
              <p className="text-[var(--fg)]">
                {patient.allergies.length > 0 ? patient.allergies.join(", ") : t("hub.none")}
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--muted)]">{t("hub.chronic")}</p>
              <p className="text-[var(--fg)]">
                {patient.chronic_conditions.length > 0
                  ? patient.chronic_conditions.join(", ")
                  : t("hub.none")}
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--muted)]">{t("hub.medications")}</p>
              <p className="text-[var(--fg)]">
                {patient.current_medications.length > 0
                  ? patient.current_medications.join(", ")
                  : t("hub.none")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {data.latest_vitals.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <VitalsChart observations={data.latest_vitals} code="bp_systolic" />
          <VitalsChart observations={data.latest_vitals} code="hemoglobin" />
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("hub.consultationsHeading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {ashaConsultations.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">{t("hub.noConsultations")}</p>
          ) : (
            ashaConsultations.map((cons) => (
              <div
                key={cons.id}
                className="space-y-2 rounded-[10px] border border-[var(--border)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[var(--fg)]">{cons.diagnosis_text}</p>
                  <span className="text-xs text-[var(--muted)]">
                    {cons.doctor_name} · {fmtDate(cons.signed_at, lang)}
                  </span>
                </div>
                {cons.advice_for_asha && (
                  <div className="rounded-[8px] bg-[var(--primary)]/10 p-3 text-sm">
                    <p className="font-bold text-[var(--primary)]">{t("hub.adviceForAsha")}</p>
                    <p className="text-[var(--fg)]">{cons.advice_for_asha}</p>
                  </div>
                )}
                {cons.prescription.length > 0 && (
                  <ul className="space-y-1 text-sm text-[var(--fg)]">
                    {cons.prescription.map((item, idx) => (
                      <li key={`${cons.id}-rx-${idx}`}>
                        {t("hub.rxLine", {
                          drug: item.drug_name,
                          dosage: item.dosage,
                          freq: item.frequency,
                          days: item.duration_days,
                        })}
                      </li>
                    ))}
                  </ul>
                )}
                {cons.follow_up_date && (
                  <p className="text-xs font-semibold text-[var(--muted)]">
                    {t("hub.followUp", { date: cons.follow_up_date })}
                  </p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("hub.encountersHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recent_encounters.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">{t("hub.noEncounters")}</p>
            ) : (
              data.recent_encounters.map((enc) => (
                <div
                  key={enc.id}
                  className="space-y-1.5 rounded-[10px] border border-[var(--border)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--fg)]">
                      {enc.type.replace(/_/g, " ")}
                    </span>
                    {enc.triage && <RiskBadge level={enc.triage.risk} />}
                  </div>
                  <p className="text-xs text-[var(--muted)]">
                    {fmtDateTime(enc.occurred_at, lang)} · {enc.performed_by_name}
                  </p>
                  {enc.notes && <p className="text-sm text-[var(--fg)]">{enc.notes}</p>}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("hub.referralsHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.referrals.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">{t("hub.noReferrals")}</p>
            ) : (
              data.referrals.map((ref) => (
                <div
                  key={ref.id}
                  className="space-y-1.5 rounded-[10px] border border-[var(--border)] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[var(--fg)]">{ref.to_facility_name}</span>
                    <Badge variant="outline">{t(`referrals.statuses.${ref.status}`)}</Badge>
                  </div>
                  <p className="text-sm text-[var(--fg)]">{ref.reason_text}</p>
                  {ref.advice_for_asha && (
                    <p className="text-sm font-semibold text-[var(--primary)]">
                      {t("hub.adviceForAsha")}: {ref.advice_for_asha}
                    </p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[var(--primary)]" />
            <span>{t("hub.appointmentsHeading")}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.upcoming_appointments.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">{t("hub.noAppointments")}</p>
          ) : (
            data.upcoming_appointments.map((appt) => (
              <div
                key={appt.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] p-3"
              >
                <div>
                  <p className="font-bold text-[var(--fg)]">
                    {appt.doctor_name} · {appt.facility_name}
                  </p>
                  <p className="text-sm text-[var(--muted)]">{fmtDateTime(appt.slot_start, lang)}</p>
                </div>
                <Badge variant="secondary">{appt.mode}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
