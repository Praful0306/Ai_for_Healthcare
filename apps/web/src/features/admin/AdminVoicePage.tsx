import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PhoneCall } from "lucide-react";
import { toast } from "sonner";
import type {
  Lang,
  TestCallRequest,
  VoiceBudget,
  VoiceBudgetUpdate,
  VoiceCall,
} from "@contracts";
import { fmtDateTime } from "@/lib/format";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function AdminVoicePage() {
  const t = useT("admin");
  const tc = useT("common");
  const lang = getAppLanguage();
  const qc = useQueryClient();

  const [totalCap, setTotalCap] = useState("1.5");
  const [dailyCap, setDailyCap] = useState("1.5");
  const [toNumber, setToNumber] = useState("+919000000001");
  const [callLang, setCallLang] = useState<Lang>("kn");
  const [scenario, setScenario] = useState<TestCallRequest["scenario"]>("CONFIRM");

  const budgetQuery = useQuery({
    queryKey: ["admin", "voice-summary"],
    queryFn: () => apiFetch<VoiceBudget>("GET", "/admin/voice/summary"),
  });

  const callsQuery = useQuery({
    queryKey: ["admin", "voice-calls"],
    queryFn: () => apiFetch<VoiceCall[]>("GET", "/admin/voice/calls"),
  });

  useEffect(() => {
    if (budgetQuery.data) {
      setTotalCap(String(budgetQuery.data.total_minutes_cap));
      setDailyCap(String(budgetQuery.data.daily_minutes_cap));
    }
  }, [budgetQuery.data]);

  const budgetMutation = useMutation({
    mutationFn: (payload: VoiceBudgetUpdate) =>
      apiFetch<VoiceBudget>("PATCH", "/admin/voice/budget", payload),
    onSuccess: () => {
      toast.success(t("voice.budgetSaved"));
      void qc.invalidateQueries({ queryKey: ["admin", "voice-summary"] });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const testCallMutation = useMutation({
    mutationFn: (payload: TestCallRequest) =>
      apiFetch<VoiceCall>("POST", "/admin/voice/test-call", payload),
    onSuccess: () => {
      toast.success(t("voice.callDispatched"));
      void qc.invalidateQueries({ queryKey: ["admin", "voice-summary"] });
      void qc.invalidateQueries({ queryKey: ["admin", "voice-calls"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  if (budgetQuery.isLoading || callsQuery.isLoading) return <LoadingState />;
  if (budgetQuery.error || !budgetQuery.data) {
    return <ErrorState error={budgetQuery.error} onRetry={() => void budgetQuery.refetch()} />;
  }

  const budget = budgetQuery.data;
  const calls = callsQuery.data ?? [];
  const usedPct =
    budget.total_minutes_cap > 0
      ? Math.min(100, Math.round((budget.minutes_used_total / budget.total_minutes_cap) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader title={t("voice.title")} subtitle={t("voice.subtitle")} />

      <dl className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t("voice.usedToday")}
          value={`${budget.minutes_used_today} min`}
          tone="teal"
        />
        <StatCard
          label={t("voice.remaining")}
          value={`${budget.remaining_minutes} min`}
          tone={budget.remaining_minutes <= 0.3 ? "danger" : "success"}
        />
        <StatCard
          label={t("voice.estCost")}
          value={`₹${budget.estimated_cost_inr.toFixed(2)}`}
          tone="amber"
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t("voice.killSwitch")}</CardTitle>
            <Badge variant="outline">{budget.voice_mode}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress value={usedPct} />
            <div className="flex items-center justify-between rounded-[12px] border border-[#DC2626]/30 bg-[#DC2626]/5 p-4">
              <div>
                <p className="font-semibold text-[var(--fg)]">{t("voice.killSwitch")}</p>
                <p className="text-xs text-[var(--muted)]">{t("voice.killHint")}</p>
              </div>
              <Switch
                checked={budget.kill_switch}
                onCheckedChange={(checked) => budgetMutation.mutate({ kill_switch: checked })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="vc-total">{t("voice.totalCap")}</Label>
                <Input
                  id="vc-total"
                  type="number"
                  step="0.1"
                  value={totalCap}
                  onChange={(e) => setTotalCap(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vc-daily">{t("voice.dailyCap")}</Label>
                <Input
                  id="vc-daily"
                  type="number"
                  step="0.1"
                  value={dailyCap}
                  onChange={(e) => setDailyCap(e.target.value)}
                />
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={budgetMutation.isPending}
              onClick={() =>
                budgetMutation.mutate({
                  total_minutes_cap: Number(totalCap),
                  daily_minutes_cap: Number(dailyCap),
                })
              }
            >
              {t("voice.saveBudget")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("voice.testCall")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                testCallMutation.mutate({
                  to_number: toNumber.trim(),
                  language: callLang,
                  scenario,
                });
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="vc-phone">{t("voice.toNumber")}</Label>
                <Input
                  id="vc-phone"
                  type="tel"
                  required
                  value={toNumber}
                  onChange={(e) => setToNumber(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{t("voice.language")}</Label>
                  <Select value={callLang} onValueChange={(v) => setCallLang(v as Lang)}>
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

                <div className="space-y-1.5">
                  <Label>{t("voice.scenario")}</Label>
                  <Select
                    value={scenario}
                    onValueChange={(v) => setScenario(v as TestCallRequest["scenario"])}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CONFIRM">CONFIRM</SelectItem>
                      <SelectItem value="RESCHEDULE">RESCHEDULE</SelectItem>
                      <SelectItem value="NO_ANSWER">NO_ANSWER</SelectItem>
                      <SelectItem value="DANGER_SIGN">DANGER_SIGN</SelectItem>
                      <SelectItem value="WRONG_PERSON">WRONG_PERSON</SelectItem>
                      <SelectItem value="NO_WEBHOOK">NO_WEBHOOK</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button type="submit" disabled={testCallMutation.isPending}>
                <PhoneCall className="h-4 w-4" />
                <span>{t("voice.sendTestCall")}</span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("voice.recentCalls")}</CardTitle>
        </CardHeader>
        <CardContent>
          {calls.length === 0 ? (
            <EmptyState title={t("voice.noCalls")} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("voice.language")}</TableHead>
                  <TableHead>{t("voice.toNumber")}</TableHead>
                  <TableHead>{t("voice.scenario")}</TableHead>
                  <TableHead>{t("overview.voiceBudget")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calls.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Badge variant="secondary">{c.language}</Badge>
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs">{c.to_number_masked}</p>
                      <p className="text-xs text-[var(--muted)]">{fmtDateTime(c.created_at, lang)}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.needs_review ? "destructive" : "success"}>
                        {c.outcome ?? c.status}
                      </Badge>
                      {c.summary && <p className="mt-1 text-xs text-[var(--muted)]">{c.summary}</p>}
                    </TableCell>
                    <TableCell className="tabular-nums">{`${c.billed_minutes}m`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
