import { useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  HealthIdCard,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

export function HealthCardPage() {
  const t = useT("citizen");
  const { patient, isLoading, error, refetch } = useSelfPatient();

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!patient) return <EmptyState title={t("card.none")} />;

  return (
    <div className="space-y-6">
      <PageHeader title={t("card.title")} subtitle={t("card.subtitle")} />

      <HealthIdCard patient={patient} />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("card.allergies")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {patient.allergies.length > 0 ? (
              patient.allergies.map((a) => (
                <Badge key={a} variant="destructive">
                  {a}
                </Badge>
              ))
            ) : (
              <p className="text-sm text-[var(--muted)]">{t("card.none")}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("card.conditions")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {patient.chronic_conditions.length > 0 ? (
              patient.chronic_conditions.map((c) => (
                <Badge key={c} variant="warning">
                  {c}
                </Badge>
              ))
            ) : (
              <p className="text-sm text-[var(--muted)]">{t("card.none")}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("card.medications")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {patient.current_medications.length > 0 ? (
              patient.current_medications.map((m) => (
                <Badge key={m} variant="secondary">
                  {m}
                </Badge>
              ))
            ) : (
              <p className="text-sm text-[var(--muted)]">{t("card.none")}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
