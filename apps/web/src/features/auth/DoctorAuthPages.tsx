import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, Clock, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import type {
  DoctorApplication,
  DoctorApplicationRequest,
  Facility,
  Lang,
  PracticeType,
} from "@contracts";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { LoadingState, ShaderBackground } from "@/components/common";
import { useTheme } from "@/app/theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

export function DoctorApplyPage() {
  const { refreshMe } = useAuth();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");
  const navigate = useNavigate();

  const [regNumber, setRegNumber] = useState("");
  const [council, setCouncil] = useState("Karnataka Medical Council");
  const [qualification, setQualification] = useState("MBBS");
  const [specialization, setSpecialization] = useState("General Medicine");
  const [experience, setExperience] = useState("5");
  const [practiceType, setPracticeType] = useState<PracticeType>("GOVT");
  const [facilityId, setFacilityId] = useState("");
  const [languages, setLanguages] = useState<Lang[]>(["kn", "en"]);

  const { data: facilities = [] } = useQuery({
    queryKey: ["public", "facilities"],
    queryFn: () => apiFetch<Facility[]>("GET", "/facilities"),
  });

  const existingApp = useQuery({
    queryKey: ["auth", "doctor-application"],
    queryFn: () => apiFetch<DoctorApplication>("GET", "/doctor/application"),
    retry: false,
  });

  useEffect(() => {
    if (existingApp.data) {
      setRegNumber(existingApp.data.registration_number);
      setCouncil(existingApp.data.council);
      setQualification(existingApp.data.qualification);
      setSpecialization(existingApp.data.specialization);
      setExperience(String(existingApp.data.years_experience));
      setPracticeType(existingApp.data.practice_type);
      setFacilityId(existingApp.data.facility_id);
      setLanguages(existingApp.data.languages);
    } else if (!facilityId && facilities.length > 0) {
      setFacilityId(facilities[0].id);
    }
  }, [existingApp.data, facilities, facilityId]);

  const submitMutation = useMutation({
    mutationFn: (payload: DoctorApplicationRequest) =>
      apiFetch<DoctorApplication>("POST", "/doctor/application", payload),
    onSuccess: async () => {
      await refreshMe();
      navigate("/doctor/status", { replace: true });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const toggleLang = (code: Lang) => {
    setLanguages((prev) =>
      prev.includes(code) ? prev.filter((l) => l !== code) : [...prev, code],
    );
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="font-display text-2xl uppercase">
            {t("doctorAuth.applyTitle")}
          </CardTitle>
          <CardDescription>{t("doctorAuth.applySubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitMutation.mutate({
                registration_number: regNumber.trim(),
                council: council.trim(),
                qualification: qualification.trim(),
                specialization: specialization.trim(),
                years_experience: Number(experience) || 1,
                languages: languages.length > 0 ? languages : ["en"],
                practice_type: practiceType,
                facility_id: facilityId,
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="doc-reg">{t("doctorAuth.regNumber")}</Label>
                <Input
                  id="doc-reg"
                  required
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                  placeholder="KMC-94210"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-council">{t("doctorAuth.council")}</Label>
                <Input
                  id="doc-council"
                  required
                  value={council}
                  onChange={(e) => setCouncil(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="doc-qual">{t("doctorAuth.qualification")}</Label>
                <Input
                  id="doc-qual"
                  required
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-spec">{t("doctorAuth.specialization")}</Label>
                <Input
                  id="doc-spec"
                  required
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-exp">{t("doctorAuth.experience")}</Label>
                <Input
                  id="doc-exp"
                  type="number"
                  min={0}
                  max={70}
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("doctorAuth.practiceType")}</Label>
                <Select
                  value={practiceType}
                  onValueChange={(v) => setPracticeType(v as PracticeType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GOVT">{t("doctorAuth.govt")}</SelectItem>
                    <SelectItem value="PRIVATE">{t("doctorAuth.private")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t("doctorAuth.facility")}</Label>
                <Select value={facilityId} onValueChange={setFacilityId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("doctorAuth.selectFacility")} />
                  </SelectTrigger>
                  <SelectContent>
                    {facilities.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("doctorAuth.languages")}</Label>
              <div className="flex flex-wrap gap-4">
                {(
                  [
                    { code: "kn", label: "ಕನ್ನಡ" },
                    { code: "hi", label: "हिन्दी" },
                    { code: "en", label: "English" },
                  ] as const
                ).map((item) => (
                  <label key={item.code} className="inline-flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={languages.includes(item.code)}
                      onCheckedChange={() => toggleLang(item.code)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={submitMutation.isPending}>
              {t("doctorAuth.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function DoctorStatusPage() {
  const { me, logout } = useAuth();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");
  const navigate = useNavigate();

  const { data: app, isLoading } = useQuery({
    queryKey: ["auth", "doctor-application"],
    queryFn: () => apiFetch<DoctorApplication>("GET", "/doctor/application"),
    retry: false,
  });

  if (isLoading) return <LoadingState className="mx-auto max-w-md py-20" />;

  const status = app?.verification_status ?? me?.doctor_verification_status ?? "PENDING";

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="font-display text-2xl uppercase">
              {t("doctorAuth.statusTitle")}
            </CardTitle>
            <Badge
              variant={
                status === "APPROVED"
                  ? "success"
                  : status === "PENDING"
                    ? "warning"
                    : "destructive"
              }
            >
              {status}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3 rounded-[12px] border border-[var(--border)] p-4">
            {status === "APPROVED" ? (
              <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
            ) : status === "PENDING" ? (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#CA8A04]" />
            ) : (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
            )}
            <div className="space-y-1 text-sm">
              <p className="font-medium text-[var(--fg)]">
                {status === "APPROVED"
                  ? t("doctorAuth.statusApproved")
                  : status === "PENDING"
                    ? t("doctorAuth.statusPending")
                    : status === "REJECTED"
                      ? t("doctorAuth.statusRejected")
                      : t("doctorAuth.statusSuspended")}
              </p>
              {app?.decision_reason && (
                <p className="text-xs text-[var(--muted)]">
                  {t("doctorAuth.reason")}: {app.decision_reason}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {status === "APPROVED" && (
              <Button className="flex-1" onClick={() => navigate("/d", { replace: true })}>
                {t("doctorAuth.enterPortal")}
              </Button>
            )}
            {status === "REJECTED" && (
              <Button asChild className="flex-1">
                <Link to="/doctor/apply">{t("doctorAuth.reapply")}</Link>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => void logout().then(() => navigate("/login"))}
            >
              {tc("logout")}
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{tc("backToHome")}</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function VerifyDoctorPage() {
  const { code = "" } = useParams();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="font-display text-2xl uppercase">
            {t("doctorAuth.verifyTitle")}
          </CardTitle>
          <CardDescription>{t("doctorAuth.verifySubtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-[12px] border border-[var(--border)] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              {t("doctorAuth.verifiedCode")}
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-[var(--primary)]">{code}</p>
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link to="/">{tc("nav.home")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
