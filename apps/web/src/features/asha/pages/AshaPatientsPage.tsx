import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QrCode as QrIcon, Search, ShieldCheck, Stethoscope, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { Scanner } from "@yudiel/react-qr-scanner";
import type { Patient } from "@contracts";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { extractQrHealthOrAccessCode } from "@/features/asha/utils";

export function AshaPatientsPage() {
  const t = useT("asha");
  const [search, setSearch] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [qrError, setQrError] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["asha", "patients", search],
    queryFn: () =>
      apiFetch<Patient[]>(
        "GET",
        `/asha/patients${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`,
      ),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("patients.title")}
        subtitle={t("patients.subtitle")}
        actions={
          <Button asChild>
            <Link to="/a/patients/new">
              <UserPlus className="h-4 w-4" />
              <span>{t("patients.registerCta")}</span>
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--muted)]" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("patients.searchPlaceholder")}
            aria-label={t("patients.searchLabel")}
            className="pl-11"
          />
        </div>
        <Button
          type="button"
          variant={showScanner ? "secondary" : "outline"}
          onClick={() => {
            setQrError(false);
            setShowScanner((prev) => !prev);
          }}
        >
          <QrIcon className="h-4 w-4" />
          <span>{showScanner ? t("patients.stopQr") : t("patients.qrScan")}</span>
        </Button>
      </div>

      {showScanner && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <p className="text-sm font-medium text-[var(--muted)]">{t("patients.qrHint")}</p>
            {qrError ? (
              <p className="text-sm font-semibold text-[#DC2626]">{t("patients.qrUnavailable")}</p>
            ) : (
              <div className="mx-auto max-w-xs overflow-hidden rounded-[12px] border border-[var(--border)]">
                <Scanner
                  onScan={(codes) => {
                    const raw = codes[0]?.rawValue;
                    if (!raw) return;
                    const code = extractQrHealthOrAccessCode(raw);
                    if (code) {
                      setSearch(code);
                      setShowScanner(false);
                    }
                  }}
                  onError={() => setQrError(true)}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title={t("patients.emptyTitle")}
          hint={t("patients.emptyHint")}
          action={
            <Button asChild>
              <Link to="/a/patients/new">{t("patients.registerCta")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {data.map((patient) => (
            <Card key={patient.id} className="glass-interactive">
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/a/patients/${patient.id}`}
                      className="text-lg font-bold text-[var(--fg)] hover:text-[var(--primary)]"
                    >
                      {patient.full_name}
                    </Link>
                    {patient.is_pregnant && (
                      <Badge variant="warning">
                        {patient.gestation_weeks
                          ? t("patients.pregnantWeeks", { weeks: patient.gestation_weeks })
                          : t("register.isPregnant")}
                      </Badge>
                    )}
                  </div>
                  <p className="font-mono text-xs font-semibold text-[var(--primary)] tabular-nums">
                    {patient.health_id}
                  </p>
                  <p className="text-sm text-[var(--muted)]">
                    {patient.village_name ?? ""}
                    {patient.age_years ? ` · ${t("patients.ageYears", { age: patient.age_years })}` : ""}
                    {patient.phone_masked ? ` · ${patient.phone_masked}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link to={`/a/visit/${patient.id}`}>
                      <Stethoscope className="h-4 w-4" />
                      <span>{t("patients.startVisit")}</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/a/access-code/${patient.id}`}>
                      <ShieldCheck className="h-4 w-4" />
                      <span>{t("patients.accessCode")}</span>
                    </Link>
                  </Button>
                  <Button asChild variant="secondary" size="sm">
                    <Link to={`/a/patients/${patient.id}`}>{t("patients.openHub")}</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
