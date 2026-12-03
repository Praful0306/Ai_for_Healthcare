import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { PhoneCall } from "lucide-react";
import { toast } from "sonner";
import { SYMPTOM_CODES, type SymptomCode, type TriageInput, type TriageResult } from "@contracts";
import { rules } from "@rules";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import { cn } from "@/lib/utils";
import { PageHeader, RiskBanner } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

const FEATURED_SYMPTOMS: SymptomCode[] = [
  "fever",
  "high_fever",
  "cough",
  "shortness_of_breath",
  "chest_pain",
  "headache",
  "severe_headache",
  "blurred_vision",
  "swelling_face_hands",
  "vomiting",
  "watery_diarrhea",
  "abdominal_pain",
  "dizziness",
  "fatigue",
  "joint_pain",
  "rash",
  "sore_throat",
  "vaginal_bleeding",
];

export function SymptomCheckPage() {
  const t = useT("citizen");
  const tc = useT("common");
  const lang = getAppLanguage();
  const { patient } = useSelfPatient();

  const [selected, setSelected] = useState<SymptomCode[]>([]);
  const [tempC, setTempC] = useState("");
  const [spo2, setSpo2] = useState("");
  const [durationDays, setDurationDays] = useState("1");
  const [result, setResult] = useState<TriageResult | null>(null);

  const assessMutation = useMutation({
    mutationFn: (payload: TriageInput) =>
      apiFetch<TriageResult>("POST", "/triage/assess", payload),
    onSuccess: (res) => {
      setResult(res);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const toggleSymptom = (code: SymptomCode) => {
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code],
    );
  };

  const getSymptomLabel = (code: SymptomCode): string => {
    const meta = rules.symptoms[code];
    return meta?.labels[lang] ?? meta?.labels.en ?? code.replace(/_/g, " ");
  };

  const displaySymptoms = FEATURED_SYMPTOMS.filter((c) => SYMPTOM_CODES.includes(c));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const vitals: TriageInput["vitals"] = {};
    if (tempC.trim()) vitals.temperature_c = Number(tempC);
    if (spo2.trim()) vitals.spo2 = Number(spo2);

    assessMutation.mutate({
      patient_id: patient?.id ?? null,
      age_years: patient?.age_years ?? null,
      sex: patient?.sex ?? null,
      is_pregnant: patient?.is_pregnant ?? false,
      gestation_weeks: patient?.gestation_weeks ?? null,
      symptoms: selected,
      symptom_duration_days: Number(durationDays) || 1,
      vitals,
      language: lang,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("check.title")} subtitle={t("check.subtitle")} />

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>{t("check.symptoms")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {displaySymptoms.map((code) => {
                const active = selected.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSymptom(code)}
                    className={cn(
                      "min-h-12 rounded-full border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                      active
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
                        : "border-[var(--border)] bg-[var(--card-solid)] text-[var(--fg)] hover:border-[var(--primary)]",
                    )}
                  >
                    {getSymptomLabel(code)}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="chk-temp">{t("check.temperature")}</Label>
                <Input
                  id="chk-temp"
                  type="number"
                  step="0.1"
                  value={tempC}
                  onChange={(e) => setTempC(e.target.value)}
                  placeholder="37.2"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chk-spo2">{t("check.spo2")}</Label>
                <Input
                  id="chk-spo2"
                  type="number"
                  value={spo2}
                  onChange={(e) => setSpo2(e.target.value)}
                  placeholder="98"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chk-days">{t("check.duration")}</Label>
                <Input
                  id="chk-days"
                  type="number"
                  min={1}
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={selected.length === 0 || assessMutation.isPending}
              className="w-full sm:w-auto"
            >
              {t("check.assess")}
            </Button>
          </CardContent>
        </Card>
      </form>

      {result && (
        <div className="space-y-4">
          {result.call_108 && (
            <div
              role="alert"
              className="rounded-[16px] border-2 border-[#DC2626] bg-[#DC2626] p-6 text-white shadow-xl"
            >
              <h2 className="font-display text-2xl font-bold uppercase">
                {t("check.emergencyTitle")}
              </h2>
              <p className="mt-1 text-sm text-red-50">{t("check.emergencyHint")}</p>
              <Button asChild variant="secondary" className="mt-4">
                <a href="tel:108">
                  <PhoneCall className="h-4 w-4" />
                  <span>{tc("call108")}</span>
                </a>
              </Button>
            </div>
          )}

          <RiskBanner result={result} />

          {result.self_care.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>{t("check.selfCare")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--fg)]">
                  {result.self_care.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
