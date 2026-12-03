import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { CreatePatientRequest, Lang, Patient, Sex, Village } from "@contracts";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";

function splitCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function AshaRegisterPatientPage() {
  const t = useT("asha");
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [ageYears, setAgeYears] = useState("");
  const [sex, setSex] = useState<Sex>("F");
  const [phone, setPhone] = useState("");
  const [villageId, setVillageId] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [isPregnant, setIsPregnant] = useState(false);
  const [gestationWeeks, setGestationWeeks] = useState("");
  const [allergies, setAllergies] = useState("");
  const [chronicConditions, setChronicConditions] = useState("");
  const [currentMedications, setCurrentMedications] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<Lang>("kn");
  const [hasSmartphone, setHasSmartphone] = useState(false);
  const [allowAiCalls, setAllowAiCalls] = useState(true);
  const [validationError, setValidationError] = useState("");

  const villagesQuery = useQuery({
    queryKey: ["asha", "villages"],
    queryFn: () => apiFetch<Village[]>("GET", "/villages"),
  });

  const registerMutation = useMutation({
    mutationFn: (payload: CreatePatientRequest) =>
      apiFetch<Patient>("POST", "/patients", payload),
    onSuccess: (created) => {
      toast.success(t("register.success", { healthId: created.health_id }));
      void qc.invalidateQueries({ queryKey: ["asha", "patients"] });
      void qc.invalidateQueries({ queryKey: ["asha", "today"] });
      navigate(`/a/patients/${created.id}`);
    },
  });

  if (villagesQuery.isLoading) return <LoadingState />;
  if (villagesQuery.error) {
    return <ErrorState error={villagesQuery.error} onRetry={() => void villagesQuery.refetch()} />;
  }

  const villages = villagesQuery.data ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !villageId) {
      setValidationError(t("register.requiredError"));
      return;
    }
    setValidationError("");

    const payload: CreatePatientRequest = {
      full_name: fullName.trim(),
      age_years: ageYears ? Number(ageYears) : null,
      sex,
      phone: phone.trim() || null,
      blood_group: bloodGroup.trim() || null,
      village_id: villageId,
      allergies: splitCsv(allergies),
      chronic_conditions: splitCsv(chronicConditions),
      current_medications: splitCsv(currentMedications),
      is_pregnant: sex === "F" ? isPregnant : false,
      gestation_weeks: sex === "F" && isPregnant && gestationWeeks ? Number(gestationWeeks) : null,
      emergency_contact: emergencyContact.trim() || null,
      preferred_language: preferredLanguage,
      has_smartphone: hasSmartphone,
      allow_ai_calls: allowAiCalls,
    };

    registerMutation.mutate(payload);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("register.title")} subtitle={t("register.subtitle")} />

      <Card>
        <CardContent className="p-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="full-name">{t("register.fullName")}</Label>
              <Input
                id="full-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t("register.fullNamePlaceholder")}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="age-years">{t("register.ageYears")}</Label>
                <Input
                  id="age-years"
                  type="number"
                  min={0}
                  max={120}
                  value={ageYears}
                  onChange={(e) => setAgeYears(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>{t("register.sex")}</Label>
                <Select value={sex} onValueChange={(v) => setSex(v as Sex)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="F">{t("register.sexOptions.F")}</SelectItem>
                    <SelectItem value="M">{t("register.sexOptions.M")}</SelectItem>
                    <SelectItem value="O">{t("register.sexOptions.O")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("register.village")}</Label>
                <Select value={villageId} onValueChange={setVillageId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("register.villagePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {villages.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.name} ({v.district})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">{t("register.phone")}</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t("register.phonePlaceholder")}
                />
              </div>
            </div>

            {sex === "F" && (
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--primary)]/5 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="is-pregnant" className="text-base font-bold">
                    {t("register.isPregnant")}
                  </Label>
                  <Switch
                    id="is-pregnant"
                    checked={isPregnant}
                    onCheckedChange={setIsPregnant}
                  />
                </div>
                {isPregnant && (
                  <div className="space-y-2">
                    <Label htmlFor="gestation-weeks">{t("register.gestationWeeks")}</Label>
                    <Input
                      id="gestation-weeks"
                      type="number"
                      min={1}
                      max={44}
                      value={gestationWeeks}
                      onChange={(e) => setGestationWeeks(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="blood-group">{t("register.bloodGroup")}</Label>
                <Input
                  id="blood-group"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder={t("register.bloodGroupPlaceholder")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emergency-contact">{t("register.emergencyContact")}</Label>
                <Input
                  id="emergency-contact"
                  type="tel"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder={t("register.phonePlaceholder")}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="allergies">{t("register.allergies")}</Label>
              <Input
                id="allergies"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder={t("register.allergiesPlaceholder")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="chronic-conditions">{t("register.chronicConditions")}</Label>
              <Input
                id="chronic-conditions"
                value={chronicConditions}
                onChange={(e) => setChronicConditions(e.target.value)}
                placeholder={t("register.chronicConditionsPlaceholder")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="current-medications">{t("register.currentMedications")}</Label>
              <Input
                id="current-medications"
                value={currentMedications}
                onChange={(e) => setCurrentMedications(e.target.value)}
                placeholder={t("register.currentMedicationsPlaceholder")}
              />
            </div>

            <div className="space-y-3 rounded-[12px] border border-[var(--border)] p-4">
              <Label>{t("register.preferredLanguage")}</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["kn", "hi", "en"] as Lang[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setPreferredLanguage(code)}
                    className={`min-h-12 rounded-[10px] border px-3 text-sm font-bold transition-colors cursor-pointer ${
                      preferredLanguage === code
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
                        : "border-[var(--border)] text-[var(--fg)]"
                    }`}
                  >
                    {code === "kn"
                      ? t("register.langKn")
                      : code === "hi"
                        ? t("register.langHi")
                        : t("register.langEn")}
                  </button>
                ))}
              </div>

              <label className="flex min-h-12 cursor-pointer items-center gap-3 pt-2">
                <Checkbox
                  checked={hasSmartphone}
                  onCheckedChange={(checked) => setHasSmartphone(checked === true)}
                />
                <span className="text-base font-medium text-[var(--fg)]">
                  {t("register.hasSmartphone")}
                </span>
              </label>

              <label className="flex min-h-12 cursor-pointer items-center gap-3">
                <Checkbox
                  checked={allowAiCalls}
                  onCheckedChange={(checked) => setAllowAiCalls(checked === true)}
                />
                <span className="text-base font-medium text-[var(--fg)]">
                  {t("register.allowAiCalls")}
                </span>
              </label>
            </div>

            {validationError && (
              <p role="alert" className="text-sm font-semibold text-[#DC2626]">
                {validationError}
              </p>
            )}

            {registerMutation.error && (
              <ErrorState error={registerMutation.error} />
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={registerMutation.isPending}
            >
              <UserPlus className="h-5 w-5" />
              <span>
                {registerMutation.isPending ? t("register.submitting") : t("register.submit")}
              </span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
