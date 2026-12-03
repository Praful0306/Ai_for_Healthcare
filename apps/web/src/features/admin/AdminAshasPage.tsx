import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, KeyRound, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import type {
  AdminCreateAshaRequest,
  AshaSummary,
  CredentialSlip,
  Facility,
  Lang,
  Village,
} from "@contracts";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function AdminAshasPage() {
  const t = useT("admin");
  const tc = useT("common");
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [slip, setSlip] = useState<CredentialSlip | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("+91");
  const [facilityId, setFacilityId] = useState("");
  const [villageIds, setVillageIds] = useState<string[]>([]);
  const [supervisor, setSupervisor] = useState("");
  const [lang, setLang] = useState<Lang>("kn");

  const ashasQuery = useQuery({
    queryKey: ["admin", "ashas"],
    queryFn: () => apiFetch<AshaSummary[]>("GET", "/admin/ashas"),
  });

  const facilitiesQuery = useQuery({
    queryKey: ["admin", "facilities"],
    queryFn: () => apiFetch<Facility[]>("GET", "/facilities"),
  });

  const villagesQuery = useQuery({
    queryKey: ["admin", "villages"],
    queryFn: () => apiFetch<Village[]>("GET", "/villages"),
  });

  useEffect(() => {
    const facs = facilitiesQuery.data ?? [];
    if (!facilityId && facs.length > 0) setFacilityId(facs[0].id);
  }, [facilitiesQuery.data, facilityId]);

  const createMutation = useMutation({
    mutationFn: (payload: AdminCreateAshaRequest) =>
      apiFetch<CredentialSlip>("POST", "/admin/ashas", payload),
    onSuccess: (created) => {
      setCreateOpen(false);
      setFullName("");
      setPhone("+91");
      setVillageIds([]);
      setSupervisor("");
      setSlip(created);
      void qc.invalidateQueries({ queryKey: ["admin", "ashas"] });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const resetMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch<CredentialSlip>("POST", `/admin/users/${userId}/reset-password`),
    onSuccess: (created) => {
      setSlip(created);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  if (ashasQuery.isLoading) return <LoadingState />;
  if (ashasQuery.error) return <ErrorState error={ashasQuery.error} onRetry={ashasQuery.refetch} />;

  const ashas = ashasQuery.data ?? [];
  const facilities = facilitiesQuery.data ?? [];
  const villages = villagesQuery.data ?? [];

  const toggleVillage = (id: string) => {
    setVillageIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ashas.title")}
        subtitle={t("ashas.subtitle")}
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>{t("ashas.create")}</span>
          </Button>
        }
      />

      {ashas.length === 0 ? (
        <EmptyState title={t("ashas.empty")} />
      ) : (
        <div className="glass-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ashas.ashaId")}</TableHead>
                <TableHead>{t("ashas.fullName")}</TableHead>
                <TableHead>{t("ashas.facility")}</TableHead>
                <TableHead>{t("ashas.villages")}</TableHead>
                <TableHead>{tc("confirm")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ashas.map((asha) => (
                <TableRow key={asha.user_id}>
                  <TableCell className="font-mono font-bold text-[var(--primary)]">
                    {asha.public_code}
                  </TableCell>
                  <TableCell>
                    <p className="font-semibold">{asha.full_name}</p>
                    <p className="text-xs text-[var(--muted)]">{asha.phone_masked ?? "—"}</p>
                  </TableCell>
                  <TableCell>{asha.phc_facility_name ?? "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {asha.villages.map((v) => (
                        <Badge key={v.id} variant="secondary">
                          {v.name}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resetMutation.isPending}
                      onClick={() => resetMutation.mutate(asha.user_id)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>{t("ashas.resetPassword")}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("ashas.create")}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({
                full_name: fullName.trim(),
                phone: phone.trim().length > 3 ? phone.trim() : null,
                phc_facility_id: facilityId,
                village_ids: villageIds.length > 0 ? villageIds : villages.slice(0, 1).map((v) => v.id),
                supervisor_name: supervisor.trim() || null,
                preferred_language: lang,
              });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="asha-name">{t("ashas.fullName")}</Label>
              <Input
                id="asha-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="asha-phone">{t("ashas.phone")}</Label>
                <Input
                  id="asha-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("ashas.language")}</Label>
                <Select value={lang} onValueChange={(v) => setLang(v as Lang)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kn">{"ಕನ್ನಡ"}</SelectItem>
                    <SelectItem value="hi">{"हिन्दी"}</SelectItem>
                    <SelectItem value="en">{"English"}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t("ashas.facility")}</Label>
                <Select value={facilityId} onValueChange={setFacilityId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {facilities.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="asha-sup">{t("ashas.supervisor")}</Label>
                <Input
                  id="asha-sup"
                  value={supervisor}
                  onChange={(e) => setSupervisor(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("ashas.villages")}</Label>
              <div className="grid grid-cols-2 gap-2">
                {villages.map((v) => (
                  <label key={v.id} className="inline-flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={villageIds.includes(v.id)}
                      onCheckedChange={() => toggleVillage(v.id)}
                    />
                    <span>{v.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {tc("cancel")}
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {t("ashas.submitCreate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(slip)}
        onOpenChange={(open) => {
          if (!open) setSlip(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ashas.slipTitle")}</DialogTitle>
            <DialogDescription>{t("ashas.slipWarning")}</DialogDescription>
          </DialogHeader>
          {slip && (
            <div className="space-y-4 rounded-[12px] border border-dashed border-[var(--border-strong)] p-4">
              <div>
                <p className="text-xs font-bold uppercase text-[var(--muted)]">
                  {t("ashas.fullName")}
                </p>
                <p className="text-base font-bold">{slip.full_name}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase text-[var(--muted)]">
                    {t("ashas.ashaId")}
                  </p>
                  <p className="font-mono text-lg font-extrabold text-[var(--primary)]">
                    {slip.public_code}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase text-[var(--muted)]">
                    {t("ashas.tempPassword")}
                  </p>
                  <p className="font-mono text-lg font-extrabold text-[#DC2626]">
                    {slip.temporary_password}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(`${slip.public_code} / ${slip.temporary_password}`)
                      .then(() => toast.success(tc("copied")));
                  }}
                >
                  <Copy className="h-4 w-4" />
                  <span>{tc("copy")}</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  <span>{t("ashas.printSlip")}</span>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <a href={slip.pdf_url} target="_blank" rel="noreferrer">
                    <Download className="h-4 w-4" />
                    <span>{t("ashas.downloadPdf")}</span>
                  </a>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
