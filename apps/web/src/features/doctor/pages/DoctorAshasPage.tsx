import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { toast } from "sonner";
import type {
  AccessGrant,
  AshaRef,
  CreateTaskRequest,
  Task,
  TaskType,
} from "@contracts";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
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

const TASK_TYPES: TaskType[] = [
  "FOLLOW_UP",
  "HIGH_RISK_VISIT",
  "ANC_DUE",
  "VACCINE_DUE",
  "REFERRAL_CHECK",
  "REMIND_PATIENT",
  "CUSTOM",
];

export function DoctorAshasPage() {
  const t = useT("doctor");
  const queryClient = useQueryClient();

  const [targetAsha, setTargetAsha] = useState<AshaRef | null>(null);
  const [patientId, setPatientId] = useState("");
  const [taskType, setTaskType] = useState<TaskType>("FOLLOW_UP");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [priority, setPriority] = useState("2");

  const ashasQuery = useQuery({
    queryKey: ["doctor", "ashas"],
    queryFn: () => apiFetch<AshaRef[]>("GET", "/doctor/ashas"),
  });

  const grantsQuery = useQuery({
    queryKey: ["doctor", "grants"],
    queryFn: () => apiFetch<AccessGrant[]>("GET", "/doctor/grants"),
  });

  const assignMutation = useMutation({
    mutationFn: (payload: CreateTaskRequest) => apiFetch<Task>("POST", "/tasks", payload),
    onSuccess: () => {
      toast.success(t("ashas.success"));
      setTargetAsha(null);
      setTitle("");
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  if (ashasQuery.isLoading) return <LoadingState />;
  if (ashasQuery.error) {
    return <ErrorState error={ashasQuery.error} onRetry={() => void ashasQuery.refetch()} />;
  }

  const grants = grantsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t("ashas.title")} subtitle={t("ashas.subtitle")} />

      {!ashasQuery.data || ashasQuery.data.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={t("ashas.emptyTitle")}
          hint={t("ashas.emptyHint")}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {ashasQuery.data.map((asha) => (
            <Card key={asha.user_id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold text-[var(--fg)]">{asha.full_name}</p>
                    <p className="font-mono text-xs text-[var(--primary)]">{asha.public_code}</p>
                    {asha.phone_masked && (
                      <p className="text-xs text-[var(--muted)]">{asha.phone_masked}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={grants.length === 0}
                    onClick={() => {
                      setTargetAsha(asha);
                      setPatientId(grants[0]?.patient_id ?? "");
                    }}
                  >
                    {t("ashas.assignTask")}
                  </Button>
                </div>
                <p className="text-xs text-[var(--muted)]">
                  <strong>{t("ashas.villages")}:</strong> {asha.villages.join(", ")}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(targetAsha)} onOpenChange={(o) => !o && setTargetAsha(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {targetAsha ? t("ashas.dialogTitle", { name: targetAsha.full_name }) : ""}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!patientId || !title.trim()) return;
              assignMutation.mutate({
                patient_id: patientId,
                type: taskType,
                title: title.trim(),
                due_date: dueDate,
                priority: Number(priority) || 2,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>{t("ashas.patientId")}</Label>
              <Select value={patientId} onValueChange={setPatientId}>
                <SelectTrigger>
                  <SelectValue placeholder={t("ashas.selectPatient")} />
                </SelectTrigger>
                <SelectContent>
                  {grants.map((g) => (
                    <SelectItem key={g.id} value={g.patient_id}>
                      {g.patient_name ?? g.patient_id} ({g.patient_health_id ?? ""})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t("ashas.taskType")}</Label>
              <Select value={taskType} onValueChange={(v) => setTaskType(v as TaskType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_TYPES.map((tt) => (
                    <SelectItem key={tt} value={tt}>
                      {t(`ashas.taskTypes.${tt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-title">{t("ashas.taskTitle")}</Label>
              <Input
                id="task-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("ashas.taskTitlePlaceholder")}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="task-due">{t("ashas.dueDate")}</Label>
                <Input
                  id="task-due"
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="task-prio">{t("ashas.priority")}</Label>
                <Input
                  id="task-prio"
                  type="number"
                  min={1}
                  max={4}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="submit" disabled={assignMutation.isPending}>
                {t("ashas.submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
