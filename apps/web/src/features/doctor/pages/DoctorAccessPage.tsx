import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QrCode } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Scanner } from "@yudiel/react-qr-scanner";
import { toast } from "sonner";
import type { AccessGrant } from "@contracts";
import { ApiClientError, apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { extractQrHealthOrAccessCode } from "@/features/asha/utils";
import { CodeInput8 } from "@/features/doctor/components/CodeInput8";

export function DoctorAccessPage() {
  const t = useT("doctor");
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [showScanner, setShowScanner] = useState(false);
  const [qrError, setQrError] = useState(false);
  const [scannedCode, setScannedCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const redeemMutation = useMutation({
    mutationFn: (code: string) =>
      apiFetch<AccessGrant>("POST", "/doctor/access/redeem", { code }),
    onSuccess: (grant) => {
      setErrorMessage(null);
      toast.success(t("access.success"));
      void qc.invalidateQueries({ queryKey: ["doctor", "grants"] });
      void qc.invalidateQueries({ queryKey: ["doctor", "dashboard"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      navigate(`/d/patients/${grant.patient_id}`);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === "ACCESS_CODE_RATE_LIMITED") {
          setErrorMessage(t("access.rateLimitedError"));
          return;
        }
        if (err.code === "ACCESS_CODE_INVALID") {
          setErrorMessage(t("access.invalidCodeError"));
          return;
        }
      }
      setErrorMessage(t("access.genericError"));
    },
  });

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader
        title={t("access.title")}
        subtitle={t("access.subtitle")}
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setQrError(false);
              setShowScanner((prev) => !prev);
            }}
          >
            <QrCode className="h-4 w-4" />
            <span>{showScanner ? t("access.stopQr") : t("access.scanQr")}</span>
          </Button>
        }
      />

      {showScanner && (
        <Card>
          <CardContent className="space-y-3 p-4">
            {qrError ? (
              <p className="text-sm font-semibold text-[#DC2626]">{t("access.qrUnavailable")}</p>
            ) : (
              <div className="mx-auto max-w-xs overflow-hidden rounded-[12px] border border-[var(--border)]">
                <Scanner
                  onScan={(codes) => {
                    const raw = codes[0]?.rawValue;
                    if (!raw) return;
                    const extracted = extractQrHealthOrAccessCode(raw);
                    if (extracted) {
                      setScannedCode(extracted);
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

      <Card>
        <CardContent className="p-6">
          <CodeInput8
            initialCode={scannedCode}
            isPending={redeemMutation.isPending}
            errorMessage={errorMessage}
            onSubmit={(code) => redeemMutation.mutate(code)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
