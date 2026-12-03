import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AuditEntry, Page } from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function AdminAuditPage() {
  const t = useT("admin");
  const lang = getAppLanguage();

  const [patientId, setPatientId] = useState("");
  const [actorId, setActorId] = useState("");
  const [applied, setApplied] = useState({ patientId: "", actorId: "", cursor: "" });

  const auditQuery = useQuery({
    queryKey: ["admin", "audit", applied],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (applied.patientId) qs.set("patient_id", applied.patientId);
      if (applied.actorId) qs.set("actor_id", applied.actorId);
      if (applied.cursor) qs.set("cursor", applied.cursor);
      const q = qs.toString();
      return apiFetch<Page<AuditEntry>>("GET", `/admin/audit${q ? `?${q}` : ""}`);
    },
  });

  if (auditQuery.isLoading) return <LoadingState />;
  if (auditQuery.error) return <ErrorState error={auditQuery.error} onRetry={auditQuery.refetch} />;

  const page = auditQuery.data ?? { items: [], next_cursor: null };

  return (
    <div className="space-y-6">
      <PageHeader title={t("audit.title")} subtitle={t("audit.subtitle")} />

      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied({
            patientId: patientId.trim(),
            actorId: actorId.trim(),
            cursor: "",
          });
        }}
      >
        <Input
          value={patientId}
          onChange={(e) => setPatientId(e.target.value)}
          placeholder={t("audit.filterPatient")}
        />
        <Input
          value={actorId}
          onChange={(e) => setActorId(e.target.value)}
          placeholder={t("audit.filterActor")}
        />
        <Button type="submit">{t("audit.apply")}</Button>
      </form>

      {page.items.length === 0 ? (
        <EmptyState title={t("audit.empty")} />
      ) : (
        <div className="glass-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("audit.title")}</TableHead>
                <TableHead>{t("ashas.fullName")}</TableHead>
                <TableHead>{t("audit.filterPatient")}</TableHead>
                <TableHead>{t("voice.scenario")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <p className="font-mono text-xs font-bold">{entry.action}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {fmtDateTime(entry.created_at, lang)}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold">{entry.actor_name ?? "system"}</p>
                    <Badge variant="outline">{entry.actor_role}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {entry.patient_id ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-[var(--muted)]">
                    {entry.entity_type} {entry.entity_id ?? ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {page.next_cursor && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setApplied((prev) => ({ ...prev, cursor: page.next_cursor ?? "" }))
            }
          >
            {t("audit.loadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
