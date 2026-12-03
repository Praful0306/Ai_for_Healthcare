import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import type {
  AccessCodeCreated,
  AccessCodeInfo,
  AccessGrant,
  AccessLogEntry,
} from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import {
  CodeDisplay,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  QrCode,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSelfPatient } from "@/features/citizen/useSelfPatient";

export function SharingPage() {
  const t = useT("citizen");
  const tc = useT("common");
  const lang = getAppLanguage();
  const qc = useQueryClient();
  const { patient, summary, isLoading: patLoading, error: patErr, refetch } = useSelfPatient();
  const [latestCode, setLatestCode] = useState<AccessCodeCreated | null>(null);

  const codesQuery = useQuery({
    queryKey: ["citizen", "access-codes", patient?.id],
    queryFn: () => apiFetch<AccessCodeInfo[]>("GET", `/patients/${patient!.id}/access-codes`),
    enabled: Boolean(patient?.id),
  });

  const logQuery = useQuery({
    queryKey: ["citizen", "access-log", patient?.id],
    queryFn: () => apiFetch<AccessLogEntry[]>("GET", `/patients/${patient!.id}/access-log`),
    enabled: Boolean(patient?.id),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiFetch<AccessCodeCreated>("POST", "/access-codes", { patient_id: patient!.id }),
    onSuccess: (created) => {
      setLatestCode(created);
      toast.success(t("share.generated"));
      void qc.invalidateQueries({ queryKey: ["citizen", "access-codes", patient?.id] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const revokeCodeMutation = useMutation({
    mutationFn: (codeId: string) =>
      apiFetch<AccessCodeInfo>("POST", `/access-codes/${codeId}/revoke`),
    onSuccess: () => {
      toast.success(t("share.revoked"));
      void qc.invalidateQueries({ queryKey: ["citizen", "access-codes", patient?.id] });
    },
  });

  const revokeGrantMutation = useMutation({
    mutationFn: (grantId: string) =>
      apiFetch<AccessGrant>("POST", `/patients/${patient!.id}/grants/${grantId}/revoke`),
    onSuccess: () => {
      toast.success(t("share.revoked"));
      void qc.invalidateQueries({ queryKey: ["citizen", "summary", patient?.id] });
    },
  });

  if (patLoading || codesQuery.isLoading || logQuery.isLoading) return <LoadingState />;
  if (patErr || codesQuery.error || logQuery.error) {
    return (
      <ErrorState
        error={patErr ?? codesQuery.error ?? logQuery.error}
        onRetry={refetch}
      />
    );
  }

  const speakCode = (code: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const utt = new SpeechSynthesisUtterance(code.replace(/-/g, " ").split("").join(" "));
    utt.lang = lang === "kn" ? "kn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
  };

  const codes = codesQuery.data ?? [];
  const logs = logQuery.data ?? [];
  const activeGrant = summary?.active_grant;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("share.title")}
        subtitle={t("share.subtitle")}
        actions={
          <Button
            type="button"
            disabled={!patient || generateMutation.isPending}
            onClick={() => generateMutation.mutate()}
          >
            <KeyRound className="h-4 w-4" />
            <span>{t("share.generate")}</span>
          </Button>
        }
      />

      {latestCode && (
        <div className="grid gap-4 md:grid-cols-[1fr_auto] items-center">
          <CodeDisplay
            code={latestCode.code}
            expiresAt={latestCode.redeem_by}
            onReadAloud={() => speakCode(latestCode.code)}
          />
          <div className="flex justify-center">
            <QrCode value={latestCode.qr_payload} size={140} />
          </div>
        </div>
      )}

      {activeGrant && !activeGrant.revoked_at && (
        <Card className="border-[var(--primary)]/40">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-base">
              {activeGrant.doctor_name ?? activeGrant.via}
            </CardTitle>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={revokeGrantMutation.isPending}
              onClick={() => revokeGrantMutation.mutate(activeGrant.id)}
            >
              {t("share.revokeGrant")}
            </Button>
          </CardHeader>
          <CardContent className="text-xs text-[var(--muted)]">
            {activeGrant.facility_name} · {fmtDateTime(activeGrant.expires_at, lang)}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("share.activeCodes")}</CardTitle>
          </CardHeader>
          <CardContent>
            {codes.length === 0 ? (
              <EmptyState title={t("share.noCodes")} />
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {codes.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--fg)]">{c.purpose}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {fmtDateTime(c.redeem_by, lang)}
                      </p>
                    </div>
                    {c.revoked_at || c.redeemed_at ? (
                      <Badge variant="secondary">
                        {c.revoked_at ? t("share.revoked") : c.purpose}
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => revokeCodeMutation.mutate(c.id)}
                      >
                        {t("share.revoke")}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("share.accessLog")}</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <EmptyState title={t("share.noLogs")} />
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {logs.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--fg)]">{entry.actor_name}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {entry.action} · {fmtDateTime(entry.occurred_at, lang)}
                      </p>
                    </div>
                    <Badge variant="outline">{entry.actor_role}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
