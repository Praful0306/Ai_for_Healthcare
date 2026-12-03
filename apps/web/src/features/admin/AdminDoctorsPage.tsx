import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DoctorApplication } from "@contracts";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

type StatusFilter = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "ALL";
type DecisionAction = "approve" | "reject" | "suspend";

export function AdminDoctorsPage() {
  const t = useT("admin");
  const tc = useT("common");
  const qc = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("PENDING");
  const [decisionModal, setDecisionModal] = useState<{
    doc: DoctorApplication;
    action: DecisionAction;
  } | null>(null);
  const [reason, setReason] = useState("");

  const doctorsQuery = useQuery({
    queryKey: ["admin", "doctors", statusFilter],
    queryFn: () =>
      apiFetch<DoctorApplication[]>(
        "GET",
        statusFilter === "ALL" ? "/admin/doctors" : `/admin/doctors?status=${statusFilter}`,
      ),
  });

  const decisionMutation = useMutation({
    mutationFn: ({
      userId,
      action,
      reasonText,
    }: {
      userId: string;
      action: DecisionAction;
      reasonText: string;
    }) =>
      apiFetch<DoctorApplication>("POST", `/admin/doctors/${userId}/${action}`, {
        reason: reasonText,
      }),
    onSuccess: () => {
      toast.success(t("doctors.updated"));
      setDecisionModal(null);
      setReason("");
      void qc.invalidateQueries({ queryKey: ["admin", "doctors"] });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  if (doctorsQuery.isLoading) return <LoadingState />;
  if (doctorsQuery.error) return <ErrorState error={doctorsQuery.error} onRetry={doctorsQuery.refetch} />;

  const doctors = doctorsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("doctors.title")} subtitle={t("doctors.subtitle")} />

      <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="PENDING">PENDING</TabsTrigger>
          <TabsTrigger value="APPROVED">APPROVED</TabsTrigger>
          <TabsTrigger value="REJECTED">REJECTED</TabsTrigger>
          <TabsTrigger value="SUSPENDED">SUSPENDED</TabsTrigger>
          <TabsTrigger value="ALL">{t("doctors.all")}</TabsTrigger>
        </TabsList>
      </Tabs>

      {doctors.length === 0 ? (
        <EmptyState title={t("doctors.empty")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {doctors.map((doc) => (
            <Card key={doc.user_id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-base">{doc.full_name}</CardTitle>
                  <p className="text-xs text-[var(--muted)]">
                    {doc.specialization} · {doc.qualification}
                  </p>
                </div>
                <Badge
                  variant={
                    doc.verification_status === "APPROVED"
                      ? "success"
                      : doc.verification_status === "PENDING"
                        ? "warning"
                        : "destructive"
                  }
                >
                  {doc.verification_status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="space-y-1 text-xs text-[var(--muted)]">
                  <p>
                    {doc.council} · {doc.registration_number}
                  </p>
                  <p>
                    {`${doc.facility_name ?? ""} (${doc.practice_type}) · ${doc.years_experience}`}
                  </p>
                  {doc.decision_reason && <p>{doc.decision_reason}</p>}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {doc.verification_status !== "APPROVED" && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setReason("Verified on NMC/KMC register");
                        setDecisionModal({ doc, action: "approve" });
                      }}
                    >
                      {t("doctors.approve")}
                    </Button>
                  )}
                  {doc.verification_status === "PENDING" && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setReason("");
                        setDecisionModal({ doc, action: "reject" });
                      }}
                    >
                      {t("doctors.reject")}
                    </Button>
                  )}
                  {doc.verification_status === "APPROVED" && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setReason("");
                        setDecisionModal({ doc, action: "suspend" });
                      }}
                    >
                      {t("doctors.suspend")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(decisionModal)}
        onOpenChange={(open) => {
          if (!open) setDecisionModal(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decisionModal?.doc.full_name} — {decisionModal?.action.toUpperCase()}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="doc-decision-reason">{t("doctors.reasonLabel")}</Label>
            <Input
              id="doc-decision-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("doctors.reasonPlaceholder")}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDecisionModal(null)}>
              {tc("cancel")}
            </Button>
            <Button
              type="button"
              disabled={!reason.trim() || decisionMutation.isPending}
              onClick={() => {
                if (!decisionModal) return;
                decisionMutation.mutate({
                  userId: decisionModal.doc.user_id,
                  action: decisionModal.action,
                  reasonText: reason.trim(),
                });
              }}
            >
              {t("doctors.confirmDecision")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
