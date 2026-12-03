import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import type { ReviewRequest, RiskLevel, TriageAssessment } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  RiskBadge,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function DoctorReviewQueuePage() {
  const t = useT("doctor");
  const lang = getAppLanguage();
  const queryClient = useQueryClient();

  const [selected, setSelected] = useState<TriageAssessment | null>(null);
  const [decision, setDecision] = useState<ReviewRequest["decision"]>("AGREED");
  const [overrideRisk, setOverrideRisk] = useState<string>("NONE");
  const [notes, setNotes] = useState("");
  const [followUpDays, setFollowUpDays] = useState("3");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "review-queue"],
    queryFn: () => apiFetch<TriageAssessment[]>("GET", "/doctor/review-queue"),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ReviewRequest }) =>
      apiFetch<TriageAssessment>("POST", `/triage/${id}/review`, body),
    onSuccess: () => {
      toast.success(t("review.success"));
      setSelected(null);
      setNotes("");
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <PageHeader title={t("review.title")} subtitle={t("review.subtitle")} />

      {!data || data.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title={t("review.emptyTitle")}
          hint={t("review.emptyHint")}
        />
      ) : (
        <div className="grid gap-4">
          {data.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={item.risk} />
                    <span className="font-bold text-[var(--fg)]">
                      {item.patient_name ?? item.patient_id}
                    </span>
                    {item.patient_health_id && (
                      <span className="font-mono text-xs text-[var(--primary)]">
                        {item.patient_health_id}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--fg)]">{item.advice_text}</p>
                  {item.red_flags.length > 0 && (
                    <p className="text-xs font-semibold text-[#DC2626]">
                      {item.red_flags.join(" · ")}
                    </p>
                  )}
                  <p className="text-xs text-[var(--muted)]">{fmtDateTime(item.created_at, lang)}</p>
                </div>

                <Button type="button" onClick={() => setSelected(item)}>
                  {t("review.reviewBtn")}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("review.dialogTitle")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!selected) return;
              const days = Number(followUpDays);
              reviewMutation.mutate({
                id: selected.id,
                body: {
                  decision,
                  notes: notes.trim() || null,
                  override_risk: overrideRisk === "NONE" ? null : (overrideRisk as RiskLevel),
                  follow_up_in_days: Number.isFinite(days) && days > 0 ? days : null,
                },
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>{t("review.decision")}</Label>
              <Select
                value={decision}
                onValueChange={(v) => setDecision(v as ReviewRequest["decision"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AGREED">{t("review.decisions.AGREED")}</SelectItem>
                  <SelectItem value="MODIFIED">{t("review.decisions.MODIFIED")}</SelectItem>
                  <SelectItem value="ESCALATED">{t("review.decisions.ESCALATED")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t("review.overrideRisk")}</Label>
              <Select value={overrideRisk} onValueChange={setOverrideRisk}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">—</SelectItem>
                  <SelectItem value="LOW">LOW</SelectItem>
                  <SelectItem value="MEDIUM">MEDIUM</SelectItem>
                  <SelectItem value="HIGH">HIGH</SelectItem>
                  <SelectItem value="EMERGENCY">EMERGENCY</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rev-notes">{t("review.notes")}</Label>
              <Textarea
                id="rev-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("review.notesPlaceholder")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rev-days">{t("review.followUpDays")}</Label>
              <Input
                id="rev-days"
                type="number"
                min={0}
                max={180}
                value={followUpDays}
                onChange={(e) => setFollowUpDays(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="submit" disabled={reviewMutation.isPending}>
                {t("review.submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
