import { useState } from "react";
import { FileSignature, Plus, Trash2 } from "lucide-react";
import type { CreateConsultationRequest, PrescriptionItem } from "@contracts";
import { useT } from "@/lib/i18n";
import { ErrorState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ConsultationFormProps {
  onSubmit: (payload: Omit<CreateConsultationRequest, "patient_id">) => void;
  isPending?: boolean;
  error?: unknown;
}

const EMPTY_ITEM: PrescriptionItem = {
  drug_name: "",
  dosage: "",
  frequency: "1-0-1",
  duration_days: 5,
  instructions: "",
};

export function ConsultationForm({ onSubmit, isPending = false, error }: ConsultationFormProps) {
  const t = useT("doctor");

  const [subjective, setSubjective] = useState("");
  const [objective, setObjective] = useState("");
  const [assessment, setAssessment] = useState("");
  const [plan, setPlan] = useState("");
  const [diagnosisText, setDiagnosisText] = useState("");
  const [adviceForAsha, setAdviceForAsha] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [bookFollowUp, setBookFollowUp] = useState(false);
  const [items, setItems] = useState<PrescriptionItem[]>([{ ...EMPTY_ITEM }]);

  const updateItem = (idx: number, patch: Partial<PrescriptionItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagnosisText.trim()) return;
    const cleanedRx = items
      .filter((it) => it.drug_name.trim())
      .map((it) => ({
        ...it,
        drug_name: it.drug_name.trim(),
        dosage: it.dosage.trim(),
        frequency: it.frequency.trim(),
        instructions: it.instructions?.trim() || null,
      }));

    onSubmit({
      subjective: subjective.trim(),
      objective: objective.trim(),
      assessment: assessment.trim(),
      plan: plan.trim(),
      diagnosis_text: diagnosisText.trim(),
      advice_for_asha: adviceForAsha.trim() || null,
      follow_up_date: followUpDate || null,
      book_follow_up: bookFollowUp,
      prescription: cleanedRx,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("patient360.newConsultation")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cons-diag">{t("patient360.diagnosis")}</Label>
            <Input
              id="cons-diag"
              required
              value={diagnosisText}
              onChange={(e) => setDiagnosisText(e.target.value)}
              placeholder={t("patient360.diagnosisPlaceholder")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cons-s">{t("patient360.subjective")}</Label>
              <Textarea
                id="cons-s"
                required
                value={subjective}
                onChange={(e) => setSubjective(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cons-o">{t("patient360.objective")}</Label>
              <Textarea
                id="cons-o"
                required
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cons-a">{t("patient360.assessment")}</Label>
              <Textarea
                id="cons-a"
                required
                value={assessment}
                onChange={(e) => setAssessment(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cons-p">{t("patient360.plan")}</Label>
              <Textarea
                id="cons-p"
                required
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-[12px] border border-[var(--border)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[var(--fg)]">
                {t("patient360.prescriptionHeading")}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])}
              >
                <Plus className="h-4 w-4" />
                <span>{t("patient360.addMedication")}</span>
              </Button>
            </div>

            {items.map((item, idx) => (
              <div
                key={idx}
                className="grid gap-2 rounded-[10px] border border-[var(--border)] p-3 sm:grid-cols-[1.4fr_1fr_1fr_90px_auto]"
              >
                <Input
                  value={item.drug_name}
                  onChange={(e) => updateItem(idx, { drug_name: e.target.value })}
                  placeholder={t("patient360.drugName")}
                  aria-label={t("patient360.drugName")}
                />
                <Input
                  value={item.dosage}
                  onChange={(e) => updateItem(idx, { dosage: e.target.value })}
                  placeholder={t("patient360.dosage")}
                  aria-label={t("patient360.dosage")}
                />
                <Input
                  value={item.frequency}
                  onChange={(e) => updateItem(idx, { frequency: e.target.value })}
                  placeholder={t("patient360.frequency")}
                  aria-label={t("patient360.frequency")}
                />
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={item.duration_days}
                  onChange={(e) =>
                    updateItem(idx, { duration_days: Number(e.target.value) || 1 })
                  }
                  placeholder={t("patient360.durationDays")}
                  aria-label={t("patient360.durationDays")}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("patient360.removeMedication")}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-[#DC2626]" />
                </Button>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cons-asha">{t("patient360.adviceForAsha")}</Label>
            <Textarea
              id="cons-asha"
              value={adviceForAsha}
              onChange={(e) => setAdviceForAsha(e.target.value)}
              placeholder={t("patient360.adviceForAshaPlaceholder")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="cons-followup">{t("patient360.followUpDate")}</Label>
              <Input
                id="cons-followup"
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>

            <label className="flex min-h-12 cursor-pointer items-center gap-2.5">
              <Checkbox
                checked={bookFollowUp}
                onCheckedChange={(checked) => setBookFollowUp(checked === true)}
              />
              <span className="text-sm font-semibold text-[var(--fg)]">
                {t("patient360.bookFollowUp")}
              </span>
            </label>
          </div>

          {error ? <ErrorState error={error} /> : null}

          <Button type="submit" size="lg" className="w-full" disabled={isPending}>
            <FileSignature className="h-5 w-5" />
            <span>
              {isPending ? t("patient360.signing") : t("patient360.signConsultation")}
            </span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
