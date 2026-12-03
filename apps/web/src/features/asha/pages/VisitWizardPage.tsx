import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  PhoneCall,
  Pill,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  OBSERVATION_UNITS,
  type CreateEncounterRequest,
  type CreateReferralRequest,
  type DoctorPublic,
  type Encounter,
  type Facility,
  type ObservationCode,
  type Patient,
  type ReasonCategory,
  type Referral,
  type SymptomCode,
  type TriageInput,
  type TriageResult,
  type Urgency,
} from "@contracts";
import { apiFetch } from "@/lib/http";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  RiskBanner,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SymptomChips } from "@/features/asha/components/SymptomChips";
import { VitalInput, WIZARD_VITALS } from "@/features/asha/components/VitalInput";
import { speakText, stopSpeaking } from "@/features/asha/utils";

type WizardStep = 1 | 2 | 3 | 4 | 5;

const REASON_CATEGORIES: ReasonCategory[] = [
  "SUSPECTED_PREECLAMPSIA",
  "HIGH_FEVER",
  "NEWBORN_DANGER",
  "LAB_ABNORMALITY",
  "RESPIRATORY_DISTRESS",
  "SEVERE_ANAEMIA",
  "OTHER",
];

function inferReasonCategory(result: TriageResult | null): ReasonCategory {
  if (!result) return "OTHER";
  if (result.red_flags.some((f) => f.includes("PREECLAMPSIA") || f.includes("ECLAMPSIA"))) {
    return "SUSPECTED_PREECLAMPSIA";
  }
  const topCond = result.conditions[0]?.condition_id;
  if (topCond === "maternal_danger" || topCond === "hypertension") return "SUSPECTED_PREECLAMPSIA";
  if (topCond === "pneumonia" || topCond === "tuberculosis") return "RESPIRATORY_DISTRESS";
  if (topCond === "anaemia") return "SEVERE_ANAEMIA";
  if (topCond === "malaria" || topCond === "dengue" || topCond === "typhoid") return "HIGH_FEVER";
  return "OTHER";
}

export function VisitWizardPage() {
  const { patientId = "" } = useParams();
  const t = useT("asha");
  const lang = getAppLanguage();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [step, setStep] = useState<WizardStep>(1);
  const [vitals, setVitals] = useState<Partial<Record<ObservationCode, number>>>({});
  const [symptoms, setSymptoms] = useState<SymptomCode[]>([]);
  const [durationDays, setDurationDays] = useState("1");
  const [notes, setNotes] = useState("");
  const [previewResult, setPreviewResult] = useState<TriageResult | null>(null);
  const [savedEncounter, setSavedEncounter] = useState<Encounter | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Step 5 referral fields
  const [facilityId, setFacilityId] = useState("");
  const [doctorId, setDoctorId] = useState<string>("any");
  const [urgency, setUrgency] = useState<Urgency>("ROUTINE");
  const [reasonCategory, setReasonCategory] = useState<ReasonCategory>("OTHER");
  const [reasonText, setReasonText] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const patientQuery = useQuery({
    queryKey: ["asha", "patient", patientId],
    queryFn: () => apiFetch<Patient>("GET", `/patients/${patientId}`),
    enabled: Boolean(patientId),
  });

  const facilitiesQuery = useQuery({
    queryKey: ["asha", "facilities"],
    queryFn: () => apiFetch<Facility[]>("GET", "/facilities"),
    enabled: step === 4 || step === 5,
  });

  const doctorsQuery = useQuery({
    queryKey: ["asha", "doctors"],
    queryFn: () => apiFetch<DoctorPublic[]>("GET", "/doctors"),
    enabled: step === 5,
  });

  const assessMutation = useMutation({
    mutationFn: (payload: TriageInput) =>
      apiFetch<TriageResult>("POST", "/triage/assess", payload),
    onSuccess: (res) => {
      setPreviewResult(res);
      setStep(3);
    },
  });

  const saveEncounterMutation = useMutation({
    mutationFn: (payload: CreateEncounterRequest) =>
      apiFetch<Encounter>("POST", "/encounters", payload),
    onSuccess: (enc) => {
      setSavedEncounter(enc);
      const finalTriage = enc.triage ?? previewResult;
      if (finalTriage) {
        setUrgency(finalTriage.recommended_urgency);
        setReasonCategory(inferReasonCategory(finalTriage));
        if (!reasonText.trim()) {
          setReasonText(finalTriage.advice_text);
        }
      }
      toast.success(t("wizard.visitSaved"));
      void qc.invalidateQueries({ queryKey: ["asha", "patient-summary", patientId] });
      void qc.invalidateQueries({ queryKey: ["asha", "today"] });
      setStep(4);
    },
  });

  const referralMutation = useMutation({
    mutationFn: (payload: CreateReferralRequest) =>
      apiFetch<Referral>("POST", "/referrals", payload),
    onSuccess: () => {
      toast.success(t("wizard.referralSent"));
      void qc.invalidateQueries({ queryKey: ["asha", "referrals"] });
      void qc.invalidateQueries({ queryKey: ["asha", "today"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      navigate("/a/referrals");
    },
  });

  const filteredDoctors = useMemo(() => {
    const docs = doctorsQuery.data ?? [];
    if (!facilityId) return docs;
    return docs.filter((d) => d.facility_id === facilityId);
  }, [doctorsQuery.data, facilityId]);

  if (patientQuery.isLoading) return <LoadingState />;
  if (patientQuery.error || !patientQuery.data) {
    return <ErrorState error={patientQuery.error} onRetry={() => void patientQuery.refetch()} />;
  }

  const patient = patientQuery.data;
  const activeResult = savedEncounter?.triage ?? previewResult;

  const toggleSymptom = (code: SymptomCode) => {
    setSymptoms((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const runLivePreview = () => {
    const cleanVitals: Partial<Record<ObservationCode, number>> = {};
    for (const [k, v] of Object.entries(vitals)) {
      if (typeof v === "number" && !Number.isNaN(v)) {
        cleanVitals[k as ObservationCode] = v;
      }
    }
    assessMutation.mutate({
      patient_id: patient.id,
      age_years: patient.age_years,
      sex: patient.sex,
      is_pregnant: patient.is_pregnant,
      gestation_weeks: patient.gestation_weeks,
      symptoms,
      symptom_duration_days: durationDays ? Number(durationDays) : null,
      vitals: cleanVitals,
      notes: notes.trim() || null,
      language: lang,
    });
  };

  const handleSaveEncounter = () => {
    const obsInputs = Object.entries(vitals)
      .filter(([, val]) => typeof val === "number" && !Number.isNaN(val))
      .map(([code, val]) => ({
        code: code as ObservationCode,
        value_num: val as number,
        unit: OBSERVATION_UNITS[code as ObservationCode],
        source: "MANUAL" as const,
      }));

    saveEncounterMutation.mutate({
      patient_id: patient.id,
      type: patient.is_pregnant ? "ANC" : "ASHA_HOME_VISIT",
      notes: notes.trim() || null,
      observations: obsInputs,
      symptoms,
      symptom_duration_days: durationDays ? Number(durationDays) : null,
    });
  };

  const handleReadAloud = (result: TriageResult) => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    const text = [result.advice_text, ...result.asha_actions].join(". ");
    const started = speakText(text, lang, () => setIsSpeaking(false));
    setIsSpeaking(started);
  };

  const handleSendReferral = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facilityId || !consentConfirmed) return;
    referralMutation.mutate({
      patient_id: patient.id,
      triage_id: savedEncounter?.triage_id ?? null,
      to_facility_id: facilityId,
      to_doctor_id: doctorId === "any" ? null : doctorId,
      urgency,
      reason_category: reasonCategory,
      reason_text: reasonText.trim() || activeResult?.advice_text || reasonCategory,
      consent_confirmed: consentConfirmed,
    });
  };

  const stepKeys = ["vitals", "symptoms", "preview", "result", "refer"] as const;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={t("wizard.title")}
        subtitle={`${patient.full_name} · ${patient.health_id}${
          patient.is_pregnant && patient.gestation_weeks
            ? ` · ${t("patients.pregnantWeeks", { weeks: patient.gestation_weeks })}`
            : ""
        }`}
      />

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
          {t("wizard.stepLabel", { current: step, total: 5 })}
        </p>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {stepKeys.map((key, idx) => {
            const stepNum = (idx + 1) as WizardStep;
            const active = step === stepNum;
            const done = step > stepNum;
            return (
              <span
                key={key}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
                    : done
                      ? "border-[var(--primary)]/40 bg-[var(--primary)]/12 text-[var(--primary)]"
                      : "border-[var(--border)] text-[var(--muted)]"
                }`}
              >
                {t(`wizard.steps.${key}`)}
              </span>
            );
          })}
        </div>
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-[var(--muted)]">{t("wizard.vitalsHint")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {WIZARD_VITALS.map((cfg) => (
              <VitalInput
                key={cfg.code}
                config={cfg}
                value={vitals[cfg.code]}
                onChange={(next) =>
                  setVitals((prev) => ({
                    ...prev,
                    [cfg.code]: next,
                  }))
                }
              />
            ))}
          </div>
          <Button type="button" size="lg" className="w-full" onClick={() => setStep(2)}>
            <span>{t("wizard.nextStep")}</span>
            <ArrowRight className="h-5 w-5" />
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--muted)]">{t("wizard.symptomsHint")}</p>
            <Badge variant="secondary">
              {t("wizard.selectedCount", { count: symptoms.length })}
            </Badge>
          </div>

          <SymptomChips selected={symptoms} onToggle={toggleSymptom} lang={lang} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="duration-days">{t("wizard.durationDays")}</Label>
              <Input
                id="duration-days"
                type="number"
                min={0}
                max={365}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="visit-notes">{t("wizard.visitNotes")}</Label>
            <Textarea
              id="visit-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("wizard.visitNotesPlaceholder")}
            />
          </div>

          {assessMutation.error && <ErrorState error={assessMutation.error} />}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button type="button" variant="outline" size="lg" onClick={() => setStep(1)}>
              <ArrowLeft className="h-5 w-5" />
              <span>{t("wizard.prevStep")}</span>
            </Button>
            <Button
              type="button"
              size="lg"
              className="flex-1"
              disabled={assessMutation.isPending}
              onClick={runLivePreview}
            >
              <span>{t("wizard.previewAssessment")}</span>
              <ArrowRight className="h-5 w-5" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && previewResult && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("wizard.livePreviewTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-[var(--muted)]">{t("wizard.livePreviewSubtitle")}</p>
              <RiskBanner result={previewResult} />
              {previewResult.conditions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-[var(--fg)]">
                    {t("wizard.conditionsTitle")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {previewResult.conditions.map((c) => (
                      <Badge key={c.condition_id} variant="outline">
                        {c.name} ({c.score})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {saveEncounterMutation.error && <ErrorState error={saveEncounterMutation.error} />}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button type="button" variant="outline" size="lg" onClick={() => setStep(2)}>
              <ArrowLeft className="h-5 w-5" />
              <span>{t("wizard.prevStep")}</span>
            </Button>
            <Button
              type="button"
              size="lg"
              className="flex-1"
              disabled={saveEncounterMutation.isPending}
              onClick={handleSaveEncounter}
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>
                {saveEncounterMutation.isPending
                  ? t("wizard.savingVisit")
                  : t("wizard.saveVisit")}
              </span>
            </Button>
          </div>
        </div>
      )}

      {step === 4 && activeResult && (
        <div className="space-y-4">
          {activeResult.call_108 && (
            <section
              role="alert"
              aria-live="assertive"
              data-testid="emergency-108-card"
              className="rounded-[16px] border-4 border-[#DC2626] bg-[#DC2626] p-6 text-white shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <AlertOctagon className="h-10 w-10 shrink-0" />
                <div>
                  <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide">
                    {t("wizard.emergencyScreenTitle")}
                  </h2>
                  <p className="text-base font-medium text-white/90">
                    {t("wizard.emergencyScreenSubtitle")}
                  </p>
                </div>
              </div>

              {activeResult.red_flags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activeResult.red_flags.map((flag) => (
                    <span
                      key={flag}
                      className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold"
                    >
                      {flag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="bg-white text-[#B91C1C] hover:bg-white/90 flex-1 font-extrabold"
                >
                  <a href="tel:108">
                    <PhoneCall className="h-5 w-5" />
                    <span>{t("wizard.call108Now")}</span>
                  </a>
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="border-white text-white hover:bg-white/15"
                  onClick={() => handleReadAloud(activeResult)}
                >
                  {isSpeaking ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                  <span>{isSpeaking ? t("wizard.stopReading") : t("wizard.readAloud")}</span>
                </Button>
              </div>
            </section>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{t("wizard.resultTitle")}</CardTitle>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleReadAloud(activeResult)}
              >
                {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{isSpeaking ? t("wizard.stopReading") : t("wizard.readAloud")}</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <RiskBanner result={activeResult} />

              {activeResult.red_flags.length > 0 && (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[#DC2626]">
                    <ShieldAlert className="h-4 w-4" />
                    <span>{t("wizard.redFlagsTitle")}</span>
                  </p>
                  <ul className="flex flex-wrap gap-2">
                    {activeResult.red_flags.map((flag) => (
                      <Badge key={flag} variant="destructive">
                        {flag}
                      </Badge>
                    ))}
                  </ul>
                </div>
              )}

              {activeResult.conditions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-[var(--fg)]">
                    {t("wizard.conditionsTitle")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activeResult.conditions.map((cond) => (
                      <Badge key={cond.condition_id} variant="outline">
                        {cond.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {activeResult.asha_actions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-[var(--fg)]">
                    {t("wizard.ashaActionsTitle")}
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-base text-[var(--fg)]">
                    {activeResult.asha_actions.map((act) => (
                      <li key={act}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeResult.asha_kit_medicines.length > 0 && (
                <div className="space-y-2 rounded-[10px] border border-[var(--border)] p-3">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--primary)]">
                    <Pill className="h-4 w-4" />
                    <span>{t("wizard.kitMedicinesTitle")}</span>
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--fg)]">
                    {activeResult.asha_kit_medicines.map((med) => (
                      <li key={med}>{med}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              type="button"
              size="lg"
              variant={activeResult.refer ? "destructive" : "default"}
              className="flex-1"
              onClick={() => setStep(5)}
            >
              <Send className="h-5 w-5" />
              <span>
                {activeResult.call_108 ? t("wizard.proceedToRefer") : t("wizard.referCta")}
              </span>
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              onClick={() => navigate(`/a/patients/${patient.id}`)}
            >
              <span>{t("wizard.finishVisit")}</span>
            </Button>
          </div>
        </div>
      )}

      {step === 5 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("wizard.referTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {facilitiesQuery.isLoading ? (
              <LoadingState />
            ) : (
              <form onSubmit={handleSendReferral} className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("wizard.referFacility")}</Label>
                  <Select value={facilityId} onValueChange={setFacilityId}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("wizard.referFacilityPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {(facilitiesQuery.data ?? []).map((fac) => (
                        <SelectItem key={fac.id} value={fac.id}>
                          {fac.name} ({fac.type})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>{t("wizard.referDoctor")}</Label>
                  <Select value={doctorId} onValueChange={setDoctorId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">{t("wizard.referDoctorAny")}</SelectItem>
                      {filteredDoctors.map((doc) => (
                        <SelectItem key={doc.user_id} value={doc.user_id}>
                          {doc.full_name} — {doc.specialization}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{t("wizard.referUrgency")}</Label>
                    <Select value={urgency} onValueChange={(v) => setUrgency(v as Urgency)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EMERGENCY">{t("wizard.urgencies.EMERGENCY")}</SelectItem>
                        <SelectItem value="URGENT">{t("wizard.urgencies.URGENT")}</SelectItem>
                        <SelectItem value="ROUTINE">{t("wizard.urgencies.ROUTINE")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("wizard.reasonCategory")}</Label>
                    <Select
                      value={reasonCategory}
                      onValueChange={(v) => setReasonCategory(v as ReasonCategory)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {REASON_CATEGORIES.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {t(`wizard.reasonCategories.${cat}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reason-text">{t("wizard.reasonText")}</Label>
                  <Textarea
                    id="reason-text"
                    required
                    value={reasonText}
                    onChange={(e) => setReasonText(e.target.value)}
                    placeholder={t("wizard.reasonTextPlaceholder")}
                  />
                </div>

                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--primary)]/5 p-3.5">
                  <Checkbox
                    checked={consentConfirmed}
                    onCheckedChange={(checked) => setConsentConfirmed(checked === true)}
                    className="mt-0.5"
                  />
                  <span className="text-sm font-semibold text-[var(--fg)]">
                    {t("wizard.consentCheckbox")}
                  </span>
                </label>

                {referralMutation.error && <ErrorState error={referralMutation.error} />}

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Button type="button" variant="outline" size="lg" onClick={() => setStep(4)}>
                    <ArrowLeft className="h-5 w-5" />
                    <span>{t("wizard.prevStep")}</span>
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    className="flex-1"
                    disabled={!facilityId || !consentConfirmed || referralMutation.isPending}
                  >
                    <Send className="h-5 w-5" />
                    <span>
                      {referralMutation.isPending
                        ? t("wizard.submittingReferral")
                        : t("wizard.submitReferral")}
                    </span>
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
