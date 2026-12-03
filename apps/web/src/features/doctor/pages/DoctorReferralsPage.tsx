import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { Link } from "react-router-dom";
import type { Referral, ReferralStatus, Urgency } from "@contracts";
import { apiFetch } from "@/lib/http";
import { fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUSES: ReferralStatus[] = ["CREATED", "BOOKED", "ACKNOWLEDGED", "SEEN", "CLOSED"];
const URGENCIES: Urgency[] = ["EMERGENCY", "URGENT", "ROUTINE"];

export function DoctorReferralsPage() {
  const t = useT("doctor");
  const lang = getAppLanguage();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [urgencyFilter, setUrgencyFilter] = useState<string>("all");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "referrals", { status: statusFilter, urgency: urgencyFilter }],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (urgencyFilter !== "all") qs.set("urgency", urgencyFilter);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return apiFetch<Referral[]>("GET", `/doctor/referrals${suffix}`);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("referrals.title")} subtitle={t("referrals.subtitle")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-lg">
        <div className="space-y-1.5">
          <Label>{t("referrals.filterStatus")}</Label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("referrals.all")}</SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`referrals.statuses.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("referrals.filterUrgency")}</Label>
          <Select value={urgencyFilter} onValueChange={setUrgencyFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("referrals.all")}</SelectItem>
              {URGENCIES.map((u) => (
                <SelectItem key={u} value={u}>
                  {t(`referrals.urgencies.${u}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title={t("referrals.emptyTitle")}
          hint={t("referrals.emptyHint")}
        />
      ) : (
        <div className="space-y-3">
          {data.map((ref) => (
            <Card key={ref.id} className="glass-interactive">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-[var(--fg)]">{ref.patient_name}</span>
                    <Badge variant={ref.urgency === "EMERGENCY" ? "destructive" : "warning"}>
                      {t(`referrals.urgencies.${ref.urgency}`)}
                    </Badge>
                    <Badge variant="outline">{t(`referrals.statuses.${ref.status}`)}</Badge>
                  </div>
                  <p className="text-sm text-[var(--muted)]">
                    {ref.patient_health_id} · {t("referrals.fromAsha", { name: ref.from_asha_name })} ·{" "}
                    {fmtDateTime(ref.created_at, lang)}
                  </p>
                  <p className="text-sm text-[var(--fg)]">{ref.reason_text}</p>
                </div>

                <Button asChild>
                  <Link to={`/d/referrals/${ref.id}`}>{t("referrals.openDetail")}</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
