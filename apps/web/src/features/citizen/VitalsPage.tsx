import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  OBSERVATION_CODES,
  OBSERVATION_UNITS,
  type Observation,
  type ObservationCode,
  type ObservationInput,
} from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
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
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

const CITIZEN_VITAL_CODES: ObservationCode[] = [
  "bp_systolic",
  "bp_diastolic",
  "heart_rate",
  "temperature_c",
  "spo2",
  "blood_glucose_random",
  "hemoglobin",
  "weight_kg",
];

export function VitalsPage() {
  const t = useT("citizen");
  const tc = useT("common");
  const lang = getAppLanguage();
  const qc = useQueryClient();
  const { patient, isLoading: patLoading, error: patErr, refetch } = useSelfPatient();

  const [selectedCode, setSelectedCode] = useState<ObservationCode>("bp_systolic");
  const [valueInput, setValueInput] = useState("");

  const obsQuery = useQuery({
    queryKey: ["citizen", "observations", patient?.id],
    queryFn: () => apiFetch<Observation[]>("GET", `/patients/${patient!.id}/observations`),
    enabled: Boolean(patient?.id),
  });

  const addMutation = useMutation({
    mutationFn: (inputs: ObservationInput[]) =>
      apiFetch<Observation[]>("POST", `/patients/${patient!.id}/observations`, inputs),
    onSuccess: () => {
      setValueInput("");
      toast.success(t("vitals.saved"));
      void qc.invalidateQueries({ queryKey: ["citizen", "observations", patient?.id] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  if (patLoading || obsQuery.isLoading) return <LoadingState />;
  if (patErr || obsQuery.error) return <ErrorState error={patErr ?? obsQuery.error} onRetry={refetch} />;

  const observations = obsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("vitals.title")} subtitle={t("vitals.subtitle")} />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("vitals.selectVital")}</Label>
            <Select
              value={selectedCode}
              onValueChange={(v) => setSelectedCode(v as ObservationCode)}
            >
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

          <VitalsChart observations={observations} code={selectedCode} height={260} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("vitals.addReading")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const num = Number(valueInput);
                if (!patient || Number.isNaN(num)) return;
                addMutation.mutate([
                  {
                    code: selectedCode,
                    value_num: num,
                    unit: OBSERVATION_UNITS[selectedCode],
                    source: "MANUAL",
                  },
                ]);
              }}
            >
              <div className="space-y-1.5">
                <Label>{t("vitals.selectVital")}</Label>
                <Select
                  value={selectedCode}
                  onValueChange={(v) => setSelectedCode(v as ObservationCode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CITIZEN_VITAL_CODES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code.replace(/_/g, " ")} ({OBSERVATION_UNITS[code]})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vital-num">
                  {t("vitals.value")} ({OBSERVATION_UNITS[selectedCode]})
                </Label>
                <Input
                  id="vital-num"
                  type="number"
                  step="0.1"
                  required
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full" disabled={addMutation.isPending}>
                {t("vitals.saveReading")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("vitals.recent")}</CardTitle>
        </CardHeader>
        <CardContent>
          {observations.length === 0 ? (
            <EmptyState title={t("vitals.empty")} />
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {[...observations]
                .sort((a, b) => new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime())
                .slice(0, 12)
                .map((o) => (
                  <div key={o.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--fg)]">{o.code.replace(/_/g, " ")}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {fmtDateTime(o.observed_at, lang)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[var(--primary)] tabular-nums">
                      {o.value_num ?? o.value_text} {o.unit}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
