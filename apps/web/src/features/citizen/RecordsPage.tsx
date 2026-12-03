import { useQuery } from "@tanstack/react-query";
import type { Consultation, ConsultationAshaView, Encounter } from "@contracts";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  RiskBadge,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

export function RecordsPage() {
  const t = useT("citizen");
  const lang = getAppLanguage();
  const { patient, isLoading: patLoading, error: patErr, refetch } = useSelfPatient();

  const encountersQuery = useQuery({
    queryKey: ["citizen", "encounters", patient?.id],
    queryFn: () => apiFetch<Encounter[]>("GET", `/patients/${patient!.id}/encounters`),
    enabled: Boolean(patient?.id),
  });

  const consultsQuery = useQuery({
    queryKey: ["citizen", "consultations", patient?.id],
    queryFn: () =>
      apiFetch<(Consultation | ConsultationAshaView)[]>(
        "GET",
        `/patients/${patient!.id}/consultations`,
      ),
    enabled: Boolean(patient?.id),
  });

  if (patLoading || encountersQuery.isLoading || consultsQuery.isLoading) {
    return <LoadingState />;
  }
  if (patErr || encountersQuery.error || consultsQuery.error) {
    return (
      <ErrorState
        error={patErr ?? encountersQuery.error ?? consultsQuery.error}
        onRetry={refetch}
      />
    );
  }

  const encounters = encountersQuery.data ?? [];
  const consultations = consultsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("records.title")} subtitle={t("records.subtitle")} />

      <Tabs defaultValue="encounters">
        <TabsList>
          <TabsTrigger value="encounters">{t("records.encounters")}</TabsTrigger>
          <TabsTrigger value="consultations">{t("records.consultations")}</TabsTrigger>
        </TabsList>

        <TabsContent value="encounters" className="space-y-4">
          {encounters.length === 0 ? (
            <EmptyState title={t("records.emptyEncounters")} />
          ) : (
            encounters.map((enc) => (
              <Card key={enc.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="text-base">{enc.type}</CardTitle>
                    <p className="text-xs text-[var(--muted)]">
                      {fmtDateTime(enc.occurred_at, lang)} · {enc.performed_by_name}
                    </p>
                  </div>
                  {enc.triage && <RiskBadge level={enc.triage.risk} />}
                </CardHeader>
                <CardContent className="space-y-3">
                  {enc.notes && <p className="text-sm text-[var(--fg)]">{enc.notes}</p>}
                  {enc.observations.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {enc.observations.map((o) => (
                        <Badge key={o.id} variant="secondary">
                          {o.code}: {o.value_num ?? o.value_text} {o.unit}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {enc.triage?.advice_text && (
                    <p className="rounded-[8px] bg-[var(--primary)]/8 p-3 text-xs text-[var(--fg)]">
                      {enc.triage.advice_text}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="consultations" className="space-y-4">
          {consultations.length === 0 ? (
            <EmptyState title={t("records.emptyConsultations")} />
          ) : (
            consultations.map((con) => (
              <Card key={con.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{con.diagnosis_text}</CardTitle>
                  <p className="text-xs text-[var(--muted)]">
                    {con.doctor_name} · {fmtDateTime(con.signed_at, lang)}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {con.prescription.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                        {t("records.prescription")}
                      </p>
                      <ul className="space-y-1 text-sm">
                        {con.prescription.map((rx, idx) => (
                          <li
                            key={`${con.id}-rx-${idx}`}
                            className="rounded-[8px] border border-[var(--border)] px-3 py-2"
                          >
                            <span className="font-semibold">{rx.drug_name}</span>
                            {` — ${rx.dosage} · ${rx.frequency} (${rx.duration_days})`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {con.advice_for_asha && (
                    <p className="text-xs text-[var(--muted)]">
                      {t("records.adviceForAsha")}: {con.advice_for_asha}
                    </p>
                  )}
                  {con.follow_up_date && (
                    <p className="text-xs font-semibold text-[var(--primary)]">
                      {t("records.followUp")}: {fmtDate(con.follow_up_date, lang)}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
