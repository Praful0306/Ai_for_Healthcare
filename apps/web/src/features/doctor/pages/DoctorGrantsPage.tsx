import { useQuery } from "@tanstack/react-query";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { AccessGrant } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { GrantCountdown } from "@/features/doctor/components/GrantCountdown";

export function DoctorGrantsPage() {
  const t = useT("doctor");
  const lang = getAppLanguage();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "grants"],
    queryFn: () => apiFetch<AccessGrant[]>("GET", "/doctor/grants"),
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("grants.title")}
        subtitle={t("grants.subtitle")}
        actions={
          <Button asChild>
            <Link to="/d/access">
              <KeyRound className="h-4 w-4" />
              <span>{t("grants.enterCodeCta")}</span>
            </Link>
          </Button>
        }
      />

      {!data || data.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title={t("grants.emptyTitle")}
          hint={t("grants.emptyHint")}
          action={
            <Button asChild>
              <Link to="/d/access">{t("grants.enterCodeCta")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((grant) => (
            <Card key={grant.id}>
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold text-[var(--fg)]">
                      {grant.patient_name ?? grant.patient_id}
                    </p>
                    <p className="font-mono text-xs text-[var(--primary)]">
                      {grant.patient_health_id}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {t("grants.viaLabel", { via: grant.via })} ·{" "}
                      {t("grants.expiresLabel", { time: fmtDateTime(grant.expires_at, lang) })}
                    </p>
                  </div>
                </div>

                <GrantCountdown expiresAt={grant.expires_at} />

                <Button asChild className="w-full">
                  <Link to={`/d/patients/${grant.patient_id}`}>{t("grants.openRecord")}</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
