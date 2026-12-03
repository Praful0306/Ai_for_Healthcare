import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { MessageJob, MessageJobStatus } from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

type JobFilter = "ALL" | MessageJobStatus;

export function AdminAutomationPage() {
  const t = useT("admin");
  const tc = useT("common");
  const lang = getAppLanguage();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<JobFilter>("ALL");

  const jobsQuery = useQuery({
    queryKey: ["admin", "jobs", statusFilter],
    queryFn: () =>
      apiFetch<MessageJob[]>(
        "GET",
        statusFilter === "ALL"
          ? "/admin/automation/jobs"
          : `/admin/automation/jobs?status=${statusFilter}`,
      ),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch<MessageJob>("POST", `/admin/automation/jobs/${id}/retry`),
    onSuccess: () => {
      toast.success(t("automation.retried"));
      void qc.invalidateQueries({ queryKey: ["admin", "jobs"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<MessageJob>("POST", `/admin/automation/jobs/${id}/cancel`),
    onSuccess: () => {
      toast.success(t("automation.cancelled"));
      void qc.invalidateQueries({ queryKey: ["admin", "jobs"] });
    },
  });

  if (jobsQuery.isLoading) return <LoadingState />;
  if (jobsQuery.error) return <ErrorState error={jobsQuery.error} onRetry={jobsQuery.refetch} />;

  const jobs = jobsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("automation.title")} subtitle={t("automation.subtitle")} />

      <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as JobFilter)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="ALL">{t("doctors.all")}</TabsTrigger>
          <TabsTrigger value="PLANNED">PLANNED</TabsTrigger>
          <TabsTrigger value="DELIVERED">DELIVERED</TabsTrigger>
          <TabsTrigger value="FAILED">FAILED</TabsTrigger>
          <TabsTrigger value="CANCELLED">CANCELLED</TabsTrigger>
        </TabsList>
      </Tabs>

      {jobs.length === 0 ? (
        <EmptyState title={t("automation.empty")} />
      ) : (
        <div className="glass-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("automation.title")}</TableHead>
                <TableHead>{t("voice.scenario")}</TableHead>
                <TableHead>{t("overview.voiceBudget")}</TableHead>
                <TableHead>{tc("confirm")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.map((job) => (
                <TableRow key={job.id}>
                  <TableCell>
                    <p className="font-semibold">{job.kind}</p>
                    <p className="text-xs text-[var(--muted)]">{fmtDateTime(job.not_before, lang)}</p>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        job.status === "DELIVERED" || job.status === "ACKED"
                          ? "success"
                          : job.status === "FAILED"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {job.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">{job.attempts}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => retryMutation.mutate(job.id)}
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>{t("automation.retry")}</span>
                      </Button>
                      {job.status !== "CANCELLED" && job.status !== "DELIVERED" && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => cancelMutation.mutate(job.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{t("automation.cancel")}</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
