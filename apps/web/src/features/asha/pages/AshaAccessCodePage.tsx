import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, KeyRound, ShieldOff } from "lucide-react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import type {
  AccessCodeCreated,
  AccessCodeInfo,
  AccessGrant,
  AccessLogEntry,
  PatientSummary,
} from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  CodeDisplay,
  ConfirmDialog,
  ErrorState,
  LoadingState,
  PageHeader,
  QrCode,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { speakText } from "@/features/asha/utils";

export function AshaAccessCodePage() {
  const { patientId = "" } = useParams();
  const t = useT("asha");
  const lang = getAppLanguage();
  const qc = useQueryClient();

  const [createdCode, setCreatedCode] = useState<AccessCodeCreated | null>(null);
  const [revokeCodeId, setRevokeCodeId] = useState<string | null>(null);
  const [revokeGrantId, setRevokeGrantId] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ["asha", "patient-summary", patientId],
    queryFn: () => apiFetch<PatientSummary>("GET", `/patients/${patientId}/summary`),
    enabled: Boolean(patientId),
  });

  const codesQuery = useQuery({
    queryKey: ["asha", "access-codes", patientId],
    queryFn: () => apiFetch<AccessCodeInfo[]>("GET", `/patients/${patientId}/access-codes`),
    enabled: Boolean(patientId),
  });

  const logQuery = useQuery({
    queryKey: ["asha", "access-log", patientId],
    queryFn: () => apiFetch<AccessLogEntry[]>("GET", `/patients/${patientId}/access-log`),
    enabled: Boolean(patientId),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiFetch<AccessCodeCreated>("POST", "/access-codes", { patient_id: patientId }),
    onSuccess: (res) => {
      setCreatedCode(res);
      toast.success(t("accessCode.generatedToast"));
      void qc.invalidateQueries({ queryKey: ["asha", "access-codes", patientId] });
    },
  });

  const revokeCodeMutation = useMutation({
    mutationFn: (codeId: string) =>
      apiFetch<AccessCodeInfo>("POST", `/access-codes/${codeId}/revoke`),
    onSuccess: () => {
      toast.success(t("accessCode.codeRevokedToast"));
      setRevokeCodeId(null);
      void qc.invalidateQueries({ queryKey: ["asha", "access-codes", patientId] });
    },
  });

  const revokeGrantMutation = useMutation({
    mutationFn: (grantId: string) =>
      apiFetch<AccessGrant>("POST", `/patients/${patientId}/grants/${grantId}/revoke`),
    onSuccess: () => {
      toast.success(t("accessCode.grantRevokedToast"));
      setRevokeGrantId(null);
      void qc.invalidateQueries({ queryKey: ["asha", "patient-summary", patientId] });
      void qc.invalidateQueries({ queryKey: ["asha", "access-log", patientId] });
    },
  });

  if (summaryQuery.isLoading || codesQuery.isLoading || logQuery.isLoading) {
    return <LoadingState />;
  }
  if (summaryQuery.error || !summaryQuery.data) {
    return <ErrorState error={summaryQuery.error} onRetry={() => void summaryQuery.refetch()} />;
  }

  const { patient, active_grant: activeGrant } = summaryQuery.data;
  const codes = codesQuery.data ?? [];
  const logs = logQuery.data ?? [];

  const handleReadCode = () => {
    if (!createdCode) return;
    const spaced = createdCode.code.split("").join(" ");
    speakText(`${t("accessCode.readCodePrefix")} ${spaced}`, lang);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={t("accessCode.title")}
        subtitle={`${patient.full_name} · ${patient.health_id}`}
      />

      <Button
        type="button"
        size="lg"
        className="w-full"
        disabled={generateMutation.isPending}
        onClick={() => generateMutation.mutate()}
      >
        <KeyRound className="h-5 w-5" />
        <span>
          {generateMutation.isPending ? t("accessCode.generating") : t("accessCode.generateBtn")}
        </span>
      </Button>

      {generateMutation.error && <ErrorState error={generateMutation.error} />}

      {createdCode && (
        <Card>
          <CardHeader>
            <CardTitle>{t("accessCode.activeCodeTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <CodeDisplay
              code={createdCode.code}
              expiresAt={createdCode.redeem_by}
              onReadAloud={handleReadCode}
              className="w-full"
            />
            <QrCode value={createdCode.qr_payload} size={160} />
          </CardContent>
        </Card>
      )}

      {activeGrant && !activeGrant.revoked_at && (
        <Card className="border-[var(--primary)]/40">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold text-[var(--fg)]">
                {activeGrant.doctor_name ?? activeGrant.facility_name}
              </p>
              <p className="text-sm text-[var(--muted)]">
                {t("accessCode.via", { via: activeGrant.via })} ·{" "}
                {fmtDateTime(activeGrant.expires_at, lang)}
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setRevokeGrantId(activeGrant.id)}
            >
              <ShieldOff className="h-4 w-4" />
              <span>{t("accessCode.revokeGrant")}</span>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("accessCode.activeCodesHeading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {codes.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">{t("accessCode.noCodes")}</p>
          ) : (
            codes.map((c) => {
              const statusLabel = c.revoked_at
                ? t("accessCode.codeRevoked")
                : c.redeemed_at
                  ? t("accessCode.codeUsed")
                  : t("accessCode.codeActive");
              return (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] p-3"
                >
                  <div>
                    <Badge
                      variant={
                        c.revoked_at ? "destructive" : c.redeemed_at ? "secondary" : "success"
                      }
                    >
                      {statusLabel}
                    </Badge>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {fmtDateTime(c.redeem_by, lang)}
                    </p>
                  </div>
                  {!c.revoked_at && !c.redeemed_at && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRevokeCodeId(c.id)}
                    >
                      <span>{t("accessCode.revokeCode")}</span>
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-[var(--primary)]" />
            <span>{t("accessCode.accessLogHeading")}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {logs.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">{t("accessCode.noAccessLog")}</p>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] p-3 text-sm"
              >
                <div>
                  <p className="font-bold text-[var(--fg)]">{entry.actor_name}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {entry.action}
                    {entry.via ? ` · ${t("accessCode.via", { via: entry.via })}` : ""}
                  </p>
                </div>
                <span className="text-xs text-[var(--muted)]">
                  {fmtDateTime(entry.occurred_at, lang)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(revokeCodeId)}
        title={t("accessCode.revokeCode")}
        body={t("accessCode.revokeCodeConfirm")}
        confirmLabel={t("accessCode.revokeCode")}
        destructive
        onOpenChange={(open) => {
          if (!open) setRevokeCodeId(null);
        }}
        onConfirm={() => {
          if (revokeCodeId) revokeCodeMutation.mutate(revokeCodeId);
        }}
      />

      <ConfirmDialog
        open={Boolean(revokeGrantId)}
        title={t("accessCode.revokeGrant")}
        body={t("accessCode.revokeGrantConfirm")}
        confirmLabel={t("accessCode.revokeGrant")}
        destructive
        onOpenChange={(open) => {
          if (!open) setRevokeGrantId(null);
        }}
        onConfirm={() => {
          if (revokeGrantId) revokeGrantMutation.mutate(revokeGrantId);
        }}
      />
    </div>
  );
}
