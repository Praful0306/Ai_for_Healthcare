import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Smartphone } from "lucide-react";
import type {
  CitizenOnboardingRequest,
  Lang,
  Me,
  Patient,
  Sex,
  UsernameAvailability,
  Village,
  VoiceGenderPref,
} from "@contracts";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiClientError } from "@/lib/http";
import { getAppLanguage, setAppLanguage, useT } from "@/lib/i18n";
import { HealthIdCard, ShaderBackground } from "@/components/common";
import { useTheme } from "@/app/theme";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const LANG_CARDS: { code: Lang; title: string; subtitle: string }[] = [
  { code: "kn", title: "ಕನ್ನಡ", subtitle: "Kannada" },
  { code: "hi", title: "हिन्दी", subtitle: "Hindi" },
  { code: "en", title: "English", subtitle: "English" },
];

export function OnboardingPage() {
  const { me, refreshMe } = useAuth();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [lang, setLang] = useState<Lang>(() => me?.preferences.preferred_language ?? getAppLanguage());
  const [username, setUsername] = useState(me?.username ?? "");
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [fullName, setFullName] = useState(me?.full_name ?? "");
  const [ageYears, setAgeYears] = useState("28");
  const [dob, setDob] = useState("");
  const [sex, setSex] = useState<Sex>("F");
  const [phone, setPhone] = useState("+91");
  const [villageId, setVillageId] = useState("");
  const [hasSmartphone, setHasSmartphone] = useState(true);
  const [allowAiCalls, setAllowAiCalls] = useState(true);
  const [voiceGender, setVoiceGender] = useState<VoiceGenderPref>("female");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [issuedPatient, setIssuedPatient] = useState<Patient | null>(null);

  const { data: villages = [] } = useQuery({
    queryKey: ["public", "villages"],
    queryFn: () => apiFetch<Village[]>("GET", "/villages"),
  });

  useEffect(() => {
    if (!villageId && villages.length > 0) {
      setVillageId(villages[0].id);
    }
  }, [villages, villageId]);

  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (clean.length < 3) {
      setUsernameStatus("idle");
      return;
    }
    setUsernameStatus("checking");
    const timer = window.setTimeout(() => {
      void apiFetch<UsernameAvailability>("GET", `/users/username-available?u=${encodeURIComponent(clean)}`)
        .then((res) => {
          setUsernameStatus(res.available ? "available" : "taken");
        })
        .catch(() => {
          setUsernameStatus("idle");
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [username]);

  const handleSelectLanguage = async (code: Lang) => {
    setLang(code);
    await setAppLanguage(code);
    setStep(2);
  };

  const handleComplete = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const payload: CitizenOnboardingRequest = {
        preferred_language: lang,
        username: username.trim().toLowerCase(),
        full_name: fullName.trim(),
        age_years: ageYears ? Number(ageYears) : null,
        dob: dob || null,
        sex,
        phone: phone.trim(),
        village_id: villageId,
        has_smartphone: hasSmartphone,
        allow_ai_calls: allowAiCalls,
        voice_gender_pref: voiceGender,
      };
      const updatedMe = await apiFetch<Me>("POST", "/onboarding/citizen", payload);
      await refreshMe();

      const patientId = updatedMe.self_patient_id;
      if (patientId) {
        const pat = await apiFetch<Patient>("GET", `/patients/${patientId}`);
        setIssuedPatient(pat);
      } else {
        const patients = await apiFetch<Patient[]>("GET", "/me/patients");
        if (patients[0]) setIssuedPatient(patients[0]);
      }
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <Card className="w-full max-w-xl">
        <CardHeader>
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
            <span>{tc("appName")}</span>
            <span>{t("onboarding.stepLabel", { step })}</span>
          </div>
          <Progress value={step * 25} className="mt-2" />
          <CardTitle className="pt-2 font-display text-2xl uppercase">
            {step === 1 && t("onboarding.languageTitle")}
            {step === 2 && t("onboarding.profileTitle")}
            {step === 3 && t("onboarding.consentTitle")}
            {step === 4 && t("onboarding.completeTitle")}
          </CardTitle>
          <CardDescription>
            {step === 1 && t("onboarding.languageSubtitle")}
            {step === 4 && t("onboarding.completeSubtitle")}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {LANG_CARDS.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => void handleSelectLanguage(item.code)}
                  className="glass-card flex min-h-28 flex-col items-center justify-center gap-1 border-2 border-[var(--border)] p-4 text-center transition-all hover:border-[var(--primary)] hover:bg-[var(--primary)]/10 cursor-pointer"
                >
                  <span className="text-2xl font-bold text-[var(--fg)]">{item.title}</span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {item.subtitle}
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="onb-username">{t("onboarding.username")}</Label>
                <Input
                  id="onb-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="lakshmi_garag"
                />
                {usernameStatus === "checking" && (
                  <p className="text-xs text-[var(--muted)]">{t("onboarding.usernameChecking")}</p>
                )}
                {usernameStatus === "available" && (
                  <p className="text-xs font-semibold text-[#16A34A]">
                    {t("onboarding.usernameAvailable")}
                  </p>
                )}
                {usernameStatus === "taken" && (
                  <p className="text-xs font-semibold text-[#DC2626]">
                    {t("onboarding.usernameTaken")}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onb-name">{t("onboarding.fullName")}</Label>
                <Input
                  id="onb-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="onb-age">{t("onboarding.ageYears")}</Label>
                  <Input
                    id="onb-age"
                    type="number"
                    min={0}
                    max={120}
                    value={ageYears}
                    onChange={(e) => setAgeYears(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onb-dob">{t("onboarding.dob")}</Label>
                  <Input
                    id="onb-dob"
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("onboarding.sex")}</Label>
                  <Select value={sex} onValueChange={(v) => setSex(v as Sex)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="F">{t("onboarding.sexF")}</SelectItem>
                      <SelectItem value="M">{t("onboarding.sexM")}</SelectItem>
                      <SelectItem value="O">{t("onboarding.sexO")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="onb-phone">{t("onboarding.phone")}</Label>
                  <Input
                    id="onb-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919876543210"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("onboarding.village")}</Label>
                  <Select value={villageId} onValueChange={setVillageId}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("onboarding.selectVillage")} />
                    </SelectTrigger>
                    <SelectContent>
                      {villages.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex justify-between gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  {t("onboarding.back")}
                </Button>
                <Button
                  type="button"
                  disabled={
                    !username.trim() ||
                    usernameStatus === "taken" ||
                    !fullName.trim() ||
                    !phone.trim() ||
                    !villageId
                  }
                  onClick={() => setStep(3)}
                >
                  {t("onboarding.next")}
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4 rounded-[12px] border border-[var(--border)] p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-semibold text-[var(--fg)]">
                    <Smartphone className="h-4 w-4 text-[var(--primary)]" />
                    <span>{t("onboarding.hasSmartphone")}</span>
                  </div>
                  <p className="text-xs text-[var(--muted)]">{t("onboarding.hasSmartphoneHint")}</p>
                </div>
                <Switch checked={hasSmartphone} onCheckedChange={setHasSmartphone} />
              </div>

              <div className="space-y-3 rounded-[12px] border border-[var(--border)] p-4">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="onb-consent"
                    checked={allowAiCalls}
                    onCheckedChange={(v) => setAllowAiCalls(v === true)}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="onb-consent">{t("onboarding.allowAiCalls")}</Label>
                    <p className="text-xs leading-relaxed text-[var(--muted)]">
                      {t("onboarding.aiConsent")}
                    </p>
                  </div>
                </div>

                {allowAiCalls && (
                  <div className="space-y-1.5 pt-2">
                    <Label>{t("onboarding.voiceGender")}</Label>
                    <Select
                      value={voiceGender}
                      onValueChange={(v) => setVoiceGender(v as VoiceGenderPref)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="female">{t("onboarding.voiceFemale")}</SelectItem>
                        <SelectItem value="male">{t("onboarding.voiceMale")}</SelectItem>
                        <SelectItem value="none">{t("onboarding.voiceNone")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  {t("onboarding.back")}
                </Button>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleComplete()}
                >
                  {t("onboarding.finish")}
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
                <CheckCircle2 className="h-5 w-5" />
                <span>{t("onboarding.completeTitle")}</span>
              </div>
              {issuedPatient && <HealthIdCard patient={issuedPatient} />}
              <Button
                type="button"
                className="w-full"
                onClick={() => navigate("/c", { replace: true })}
              >
                {t("onboarding.goHome")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
