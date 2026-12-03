import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { AppointmentMode, AvailabilityRule, PutAvailabilityRequest } from "@contracts";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const DEFAULT_RULES: AvailabilityRule[] = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
  day_of_week: day,
  start_time: "09:00",
  end_time: "13:00",
  slot_minutes: 15,
  mode: "IN_PERSON",
  active: day < 6,
}));

export function DoctorAvailabilityPage() {
  const t = useT("doctor");
  const queryClient = useQueryClient();
  const [rules, setRules] = useState<AvailabilityRule[]>(DEFAULT_RULES);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["doctor", "availability"],
    queryFn: () => apiFetch<AvailabilityRule[]>("GET", "/doctor/availability"),
  });

  useEffect(() => {
    if (!data || data.length === 0) return;
    const byDay = new Map(data.map((r) => [r.day_of_week, r]));
    setRules(
      [0, 1, 2, 3, 4, 5, 6].map(
        (day) =>
          byDay.get(day) ?? {
            day_of_week: day,
            start_time: "09:00",
            end_time: "13:00",
            slot_minutes: 15,
            mode: "IN_PERSON",
            active: false,
          },
      ),
    );
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (payload: PutAvailabilityRequest) =>
      apiFetch<AvailabilityRule[]>("PUT", "/doctor/availability", payload),
    onSuccess: () => {
      toast.success(t("availability.saved"));
      void queryClient.invalidateQueries({ queryKey: ["doctor"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("access.genericError"));
    },
  });

  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const updateDay = (day: number, patch: Partial<AvailabilityRule>) => {
    setRules((prev) => prev.map((r) => (r.day_of_week === day ? { ...r, ...patch } : r)));
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("availability.title")} subtitle={t("availability.subtitle")} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate({ rules });
        }}
        className="space-y-4"
      >
        <div className="grid gap-3">
          {rules.map((rule) => (
            <Card key={rule.day_of_week}>
              <CardContent className="grid gap-3 p-4 sm:grid-cols-6 sm:items-center">
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Checkbox
                    id={`day-${rule.day_of_week}`}
                    checked={rule.active}
                    onCheckedChange={(checked) =>
                      updateDay(rule.day_of_week, { active: checked === true })
                    }
                  />
                  <Label htmlFor={`day-${rule.day_of_week}`} className="font-bold">
                    {t(`availability.days.${rule.day_of_week}`)}
                  </Label>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{t("availability.startTime")}</Label>
                  <Input
                    type="time"
                    value={rule.start_time.slice(0, 5)}
                    disabled={!rule.active}
                    onChange={(e) => updateDay(rule.day_of_week, { start_time: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{t("availability.endTime")}</Label>
                  <Input
                    type="time"
                    value={rule.end_time.slice(0, 5)}
                    disabled={!rule.active}
                    onChange={(e) => updateDay(rule.day_of_week, { end_time: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{t("availability.slotMinutes")}</Label>
                  <Input
                    type="number"
                    min={5}
                    max={120}
                    value={rule.slot_minutes}
                    disabled={!rule.active}
                    onChange={(e) =>
                      updateDay(rule.day_of_week, { slot_minutes: Number(e.target.value) || 15 })
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{t("availability.mode")}</Label>
                  <Select
                    value={rule.mode}
                    disabled={!rule.active}
                    onValueChange={(v) => updateDay(rule.day_of_week, { mode: v as AppointmentMode })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="IN_PERSON">{t("availability.modes.IN_PERSON")}</SelectItem>
                      <SelectItem value="TELECONSULT">
                        {t("availability.modes.TELECONSULT")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Button type="submit" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? t("availability.saving") : t("availability.save")}
        </Button>
      </form>
    </div>
  );
}
