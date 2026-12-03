import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import type { AccessGrant, Referral, ReferralPacket, RespondReferralRequest } from "@contracts";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { ReferralPacketView } from "@/features/doctor/components/ReferralPacketView";

export function ReferralDetailPage() {
  const { id = "" } = useParams();
  const t = useT("doctor");
  const navigate = useNavigate();
  const qc = useQueryClient();

  const referralQuery = useQuery({
    queryKey: ["doctor", "referral", id],
    queryFn: () => apiFetch<Referral>("GET", `/referrals/${id}`),
    enabled: Boolean(id),
  });

  const packetQuery = useQuery({
    queryKey: ["doctor", "referral-packet", id],
    queryFn: () => apiFetch<ReferralPacket>("GET", `/referrals/${id}/packet`),
    enabled: Boolean(id),
  });

  const acknowledgeMutation = useMutation({
    mutationFn: () => apiFetch<Referral>("POST", `/referrals/${id}/acknowledge`),
    onSuccess: () => {
      toast.success(t("packet.ackSuccess"));
      void qc.invalidateQueries({ queryKey: ["doctor"] });
    },
  });

  const openRecordMutation = useMutation({
    mutationFn: () => apiFetch<AccessGrant>("POST", `/referrals/${id}/open-record`),
    onSuccess: (grant) => {
      toast.success(t("access.success"));
      void qc.invalidateQueries({ queryKey: ["doctor", "grants"] });
      void qc.invalidateQueries({ queryKey: ["doctor", "dashboard"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      navigate(`/d/patients/${grant.patient_id}`);
    },
  });

  const respondMutation = useMutation({
    mutationFn: (payload: RespondReferralRequest) =>
      apiFetch<Referral>("POST", `/referrals/${id}/respond`, payload),
    onSuccess: () => {
      toast.success(t("packet.respondSuccess"));
      void qc.invalidateQueries({ queryKey: ["doctor"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const closeMutation = useMutation({
    mutationFn: () => apiFetch<Referral>("POST", `/referrals/${id}/close`),
    onSuccess: () => {
      toast.success(t("packet.closeSuccess"));
      void qc.invalidateQueries({ queryKey: ["doctor"] });
    },
  });

  if (referralQuery.isLoading || packetQuery.isLoading) return <LoadingState />;
  if (referralQuery.error || !referralQuery.data) {
    return <ErrorState error={referralQuery.error} onRetry={() => void referralQuery.refetch()} />;
  }
  if (packetQuery.error || !packetQuery.data) {
    return <ErrorState error={packetQuery.error} onRetry={() => void packetQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("packet.title")}
        subtitle={`${referralQuery.data.patient_name} · ${referralQuery.data.patient_health_id}`}
        actions={
          <Button asChild variant="outline">
            <Link to="/d/referrals">
              <ArrowLeft className="h-4 w-4" />
              <span>{t("packet.backToInbox")}</span>
            </Link>
          </Button>
        }
      />

      <ReferralPacketView
        referral={referralQuery.data}
        packet={packetQuery.data}
        onAcknowledge={() => acknowledgeMutation.mutate()}
        onOpenRecord={() => openRecordMutation.mutate()}
        onRespond={(payload) => respondMutation.mutate(payload)}
        onClose={() => closeMutation.mutate()}
        isAcknowledging={acknowledgeMutation.isPending}
        isOpeningRecord={openRecordMutation.isPending}
        isResponding={respondMutation.isPending}
        isClosing={closeMutation.isPending}
      />
    </div>
  );
}
