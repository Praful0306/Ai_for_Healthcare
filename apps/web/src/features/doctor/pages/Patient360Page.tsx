import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  OBSERVATION_CODES,
  OBSERVATION_UNITS,
  type Consultation,
  type CreateConsultationRequest,
  type Encounter,
  type Observation,
  type ObservationCode,
  type ObservationInput,
  type PatientSummary,
} from "@contracts";
import { ApiClientError, apiFetch } from "@/lib/http";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  HealthIdCard,
  LoadingState,
  PageHeader,
  RiskBadge,
  VitalsChart,
} from "@/components/common";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConsultationForm } from "@/features/doctor/components/ConsultationForm";
import { GrantCountdown } from "@/features/doctor/components/GrantCountdown";

export function Patient360Page() {
  const { id } = useParams<{ id: string }>();
  const t = useT("doctor");
  const lang = getAppLanguage();
  const queryClient = useQueryClient();

  const [vitalCode, setVitalCode] = useState<ObservationCode>("bp_systolic");
  const [vitalValue, setVitalValue] = useState("");
  const [expiredLocally, setExpiredLocally] = useState(false);

  const summaryQuery = useQuery({
    queryKey: ["doctor", "patient-summary", id],
    queryFn: () => apiFetch<PatientSummary>("GET", `/patients/${id}/summary`),
    enabled: Boolean(id),
    retry: false,
  });

  const encountersQuery = useQuery({
    queryKey: ["doctor", "patient-encounters", id],
    queryFn: () => apiFetch<Encounter[]>("GET", `/patients/${id}/encounters`),
    enabled: Boolean(id) && Boolean(summaryQuery.data),
  });

  const obsQuery = useQuery({
    queryKey: ["doctor", "patient-observations", id],
    queryFn: () => apiFetch<Observation[]>("GET", `/patients/${id}/observations`),
    enabled: Boolean(id) && Boolean(summaryQuery.data),
  });

  const consultsQuery = useQuery({
    queryKey: ["doctor", "patient-consultations", id],
    queryFn: () => apiFetch<Consultation[]>("GET", `/patients/${id}/consultations`),
    enabled: Boolean(id) && Boolean(summaryQuery.data),
  });

  const addVitalMutation = useMutation({
    mutationFn: (payload: ObservationInput[]) =>
      apiFetch<Observation[]>("POST", `/patients/${id}/observations`, payload),
    onSuccess: () => {
      toast.success(t("patient360.vitalSaved"));
      setVitalValue("");
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  const consultMutation = useMutation({
    mutationFn: (payload: Omit<CreateConsultationRequest, "patient_id">) =>
      apiFetch<Consultation>("POST", "/consultations", {
        ...payload,
        patient_id: id ?? "",
      }),
    onSuccess: () => {
      toast.success(t("patient360.consultationSigned"));
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  if (summaryQuery.isLoading) return <LoadingState />;

  const isExpiredErr =
    summaryQuery.error instanceof ApiClientError &&
    (summaryQuery.error.status === 404 || summaryQuery.error.code === "GRANT_EXPIRED");

  if (expiredLocally || isExpiredErr) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("patient360.title")} />
        <GrantCountdown
          expiresAt={new Date(0).toISOString()}
          showExpiredCard
        />
      </div>
    );
  }

  if (summaryQuery.error || !summaryQuery.data) {
    return <ErrorState error={summaryQuery.error} onRetry={() => void summaryQuery.refetch()} />;
  }

  const summary = summaryQuery.data;
  const encounters = encountersQuery.data ?? summary.recent_encounters;
  const observations = obsQuery.data ?? summary.latest_vitals;
  const consultations = (consultsQuery.data ?? summary.recent_consultations) as Consultation[];

  return (
    <div className="space-y-6">
      <PageHeader
        title={summary.patient.full_name}
        subtitle={`${summary.patient.health_id} · ${summary.patient.village_name ?? ""}`}
        actions={
          summary.active_grant ? (
            <GrantCountdown
              expiresAt={summary.active_grant.expires_at}
              onExpired={() => {
                setExpiredLocally(true);
                void summaryQuery.refetch();
              }}
            />
          ) : undefined
        }
      />

      <HealthIdCard patient={summary.patient} />

      <Tabs defaultValue="summary" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="summary">{t("patient360.tabs.summary")}</TabsTrigger>
          <TabsTrigger value="visits">{t("patient360.tabs.ashaVisits")}</TabsTrigger>
          <TabsTrigger value="vitals">{t("patient360.tabs.vitals")}</TabsTrigger>
          <TabsTrigger value="consultations">{t("patient360.tabs.consultations")}</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("patient360.allergies")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                <strong>{t("patient360.allergies")}:</strong>{" "}
                {summary.patient.allergies.length > 0
                  ? summary.patient.allergies.join(", ")
                  : t("patient360.none")}
              </p>
              <p>
                <strong>{t("patient360.chronic")}:</strong>{" "}
                {summary.patient.chronic_conditions.length > 0
                  ? summary.patient.chronic_conditions.join(", ")
                  : t("patient360.none")}
              </p>
              <p>
                <strong>{t("patient360.medications")}:</strong>{" "}
                {summary.patient.current_medications.length > 0
                  ? summary.patient.current_medications.join(", ")
                  : t("patient360.none")}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("patient360.ashaAssigned")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {summary.assigned_asha ? (
                <div className="space-y-1">
                  <p className="font-bold text-[var(--fg)]">{summary.assigned_asha.full_name}</p>
                  <p className="font-mono text-xs text-[var(--primary)]">
                    {summary.assigned_asha.public_code}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {summary.assigned_asha.villages.join(", ")}
                  </p>
                </div>
              ) : (
                <p className="text-[var(--muted)]">{t("patient360.noAsha")}</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="visits" className="space-y-3">
          {encounters.length === 0 ? (
            <EmptyState title={t("patient360.noAshaVisits")} />
          ) : (
            encounters.map((enc) => (
              <Card key={enc.id}>
                <CardContent className="space-y-2 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[var(--fg)]">{enc.type}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {t("patient360.performedBy", {
                          name: enc.performed_by_name,
                          role: enc.performed_by_role,
                        })}{" "}
                        · {fmtDateTime(enc.occurred_at, lang)}
                      </p>
                    </div>
                    {enc.triage && <RiskBadge level={enc.triage.risk} />}
                  </div>
                  {enc.notes && <p className="text-sm text-[var(--fg)]">{enc.notes}</p>}
                  {enc.observations.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {enc.observations.map((o) => (
                        <span
                          key={o.id}
                          className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs font-semibold"
                        >
                          {o.code}: {o.value_num ?? o.value_text} {o.unit}
                        </span>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="vitals" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("patient360.addVitalTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(vitalValue);
                  if (!Number.isFinite(parsed)) return;
                  addVitalMutation.mutate([
                    {
                      code: vitalCode,
                      value_num: parsed,
                      unit: OBSERVATION_UNITS[vitalCode],
                      source: "MANUAL",
                    },
                  ]);
                }}
                className="grid gap-3 sm:grid-cols-3 sm:items-end"
              >
                <div className="space-y-1.5">
                  <Label>{t("patient360.vitalCode")}</Label>
                  <Select
                    value={vitalCode}
                    onValueChange={(val) => setVitalCode(val as ObservationCode)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OBSERVATION_CODES.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code} ({OBSERVATION_UNITS[code]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-vital-val">{t("patient360.vitalValue")}</Label>
                  <Input
                    id="doc-vital-val"
                    type="number"
                    step="0.1"
                    required
                    value={vitalValue}
                    onChange={(e) => setVitalValue(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={addVitalMutation.isPending}>
                  {t("patient360.saveVital")}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <VitalsChart observations={observations} code="bp_systolic" />
            <VitalsChart observations={observations} code="temperature_c" />
          </div>
        </TabsContent>

        <TabsContent value="consultations" className="space-y-6">
          <ConsultationForm
            onSubmit={(payload) => consultMutation.mutate(payload)}
            isPending={consultMutation.isPending}
            error={consultMutation.error}
          />

          <div className="space-y-3">
            {consultations.length === 0 ? (
              <EmptyState title={t("patient360.consultationsEmpty")} />
            ) : (
              consultations.map((cons) => (
                <Card key={cons.id}>
                  <CardContent className="space-y-2 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-base font-bold text-[var(--fg)]">{cons.diagnosis_text}</p>
                      <span className="text-xs text-[var(--muted)]">
                        {cons.doctor_name} · {fmtDate(cons.signed_at, lang)}
                      </span>
                    </div>
                    {cons.assessment && <p className="text-sm text-[var(--fg)]">{cons.assessment}</p>}
                    {cons.advice_for_asha && (
                      <p className="rounded-[8px] bg-[var(--primary)]/10 p-2.5 text-sm text-[var(--fg)]">
                        <strong>{t("patient360.adviceForAsha")}:</strong> {cons.advice_for_asha}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
