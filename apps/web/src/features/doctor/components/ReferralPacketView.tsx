import { useState } from "react";
import { Check, FolderOpen, PhoneCall, Send, UserCheck, XCircle } from "lucide-react";
import type {
  ObservationCode,
  Referral,
  ReferralPacket,
  RespondReferralRequest,
} from "@contracts";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { getAppLanguage, useT } from "@/lib/i18n";
import { RiskBanner, VitalsChart } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ReferralPacketViewProps {
  referral: Referral;
  packet: ReferralPacket;
  onAcknowledge: () => void;
  onOpenRecord: () => void;
  onRespond: (payload: RespondReferralRequest) => void;
  onClose: () => void;
  isAcknowledging?: boolean;
  isOpeningRecord?: boolean;
  isResponding?: boolean;
  isClosing?: boolean;
}

export function ReferralPacketView({
  referral,
  packet,
  onAcknowledge,
  onOpenRecord,
  onRespond,
  onClose,
  isAcknowledging = false,
  isOpeningRecord = false,
  isResponding = false,
  isClosing = false,
}: ReferralPacketViewProps) {
  const t = useT("doctor");
  const lang = getAppLanguage();

  const [doctorResponse, setDoctorResponse] = useState(referral.doctor_response ?? "");
  const [adviceForAsha, setAdviceForAsha] = useState(referral.advice_for_asha ?? "");
  const [followUpDays, setFollowUpDays] = useState("3");

  const { content } = packet;
  const patient = content.patient_summary;
  const trendEntries = Object.entries(content.vitals_trends).slice(0, 2);
  const canAcknowledge = referral.status === "CREATED" || referral.status === "BOOKED";
  const canClose = referral.status !== "CLOSED" && referral.status !== "CANCELLED";

  const handleSubmitResponse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorResponse.trim()) return;
    onRespond({
      doctor_response: doctorResponse.trim(),
      advice_for_asha: adviceForAsha.trim() || null,
      follow_up_in_days: followUpDays ? Number(followUpDays) : null,
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_0.9fr]">
      <div className="space-y-5">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>{t("packet.reasonHeading")}</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Badge variant={referral.urgency === "EMERGENCY" ? "destructive" : "warning"}>
                {t(`referrals.urgencies.${referral.urgency}`)}
              </Badge>
              <Badge variant="outline">{t(`referrals.statuses.${referral.status}`)}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
              {t(`referrals.reasonCategories.${content.reason_category}`)}
            </p>
            <p className="text-base leading-relaxed text-[var(--fg)]">{content.reason_text}</p>
          </CardContent>
        </Card>

        {content.triage_summary && (
          <Card>
            <CardHeader>
              <CardTitle>{t("packet.triageHeading")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <RiskBanner result={content.triage_summary} />
              {content.triage_summary.conditions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase text-[var(--muted)]">
                    {t("packet.matchedConditions")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {content.triage_summary.conditions.map((cond) => (
                      <Badge key={cond.condition_id} variant="secondary">
                        {cond.name} ({cond.score})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{t("packet.vitalsHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {content.latest_vitals.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">{t("packet.noVitals")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {content.latest_vitals.map((obs) => (
                  <div
                    key={obs.id}
                    className="rounded-[10px] border border-[var(--border)] p-3"
                  >
                    <p className="text-xs font-bold uppercase text-[var(--muted)]">
                      {obs.code.replace(/_/g, " ")}
                    </p>
                    <p className="font-mono text-lg font-bold text-[var(--fg)] tabular-nums">
                      {obs.value_num ?? obs.value_text} {obs.unit}
                    </p>
                    <p className="text-xs text-[var(--muted)]">{fmtDate(obs.observed_at, lang)}</p>
                  </div>
                ))}
              </div>
            )}

            {trendEntries.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {trendEntries.map(([code, obsList]) => (
                  <VitalsChart
                    key={code}
                    observations={obsList}
                    code={code as ObservationCode}
                    height={160}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("packet.historyHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {content.recent_encounters.length === 0 &&
            content.recent_consultations.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">{t("packet.noHistory")}</p>
            ) : (
              <>
                {content.recent_encounters.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase text-[var(--muted)]">
                      {t("packet.recentEncounters")}
                    </p>
                    {content.recent_encounters.map((enc) => (
                      <div
                        key={enc.id}
                        className="rounded-[10px] border border-[var(--border)] p-3 text-sm"
                      >
                        <p className="font-bold text-[var(--fg)]">
                          {enc.type.replace(/_/g, " ")} · {fmtDateTime(enc.occurred_at, lang)}
                        </p>
                        {enc.notes && <p className="text-[var(--muted)]">{enc.notes}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {content.recent_consultations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase text-[var(--muted)]">
                      {t("packet.recentConsultations")}
                    </p>
                    {content.recent_consultations.map((cons) => (
                      <div
                        key={cons.id}
                        className="rounded-[10px] border border-[var(--border)] p-3 text-sm"
                      >
                        <p className="font-bold text-[var(--fg)]">{cons.diagnosis_text}</p>
                        {cons.advice_for_asha && (
                          <p className="text-[var(--muted)]">{cons.advice_for_asha}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>{t("packet.patientSummaryHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-lg font-bold text-[var(--fg)]">{patient.full_name}</p>
              <p className="font-mono text-xs font-semibold text-[var(--primary)]">
                {patient.health_id}
              </p>
              <p className="text-[var(--muted)]">
                {patient.age_years
                  ? t("packet.ageSex", { age: patient.age_years, sex: patient.sex })
                  : patient.sex}
                {patient.village_name ? ` · ${patient.village_name}` : ""}
              </p>
            </div>

            {patient.is_pregnant && (
              <Badge variant="warning">
                {t("packet.pregnantWeeks", { weeks: patient.gestation_weeks ?? 0 })}
              </Badge>
            )}

            <div>
              <p className="font-bold text-[var(--muted)]">{t("packet.allergies")}</p>
              <p className="text-[var(--fg)]">
                {patient.allergies.length > 0 ? patient.allergies.join(", ") : t("packet.none")}
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--muted)]">{t("packet.chronic")}</p>
              <p className="text-[var(--fg)]">
                {patient.chronic_conditions.length > 0
                  ? patient.chronic_conditions.join(", ")
                  : t("packet.none")}
              </p>
            </div>
            <div>
              <p className="font-bold text-[var(--muted)]">{t("packet.medications")}</p>
              <p className="text-[var(--fg)]">
                {patient.current_medications.length > 0
                  ? patient.current_medications.join(", ")
                  : t("packet.none")}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-[var(--primary)]" />
              <span>{t("packet.ashaContactHeading")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="font-bold text-[var(--fg)]">{content.asha_contact.full_name}</p>
            <p className="font-mono text-xs text-[var(--muted)]">
              {content.asha_contact.public_code} · {content.asha_contact.villages.join(", ")}
            </p>
            {content.asha_contact.phone_masked && (
              <Button asChild variant="outline" size="sm" className="w-full">
                <a href={`tel:${content.asha_contact.phone_masked}`}>
                  <PhoneCall className="h-4 w-4" />
                  <span>
                    {t("packet.callAsha")} ({content.asha_contact.phone_masked})
                  </span>
                </a>
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="border-[var(--primary)]/35">
          <CardHeader>
            <CardTitle>{t("packet.actionsHeading")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                disabled={!canAcknowledge || isAcknowledging}
                onClick={onAcknowledge}
              >
                <Check className="h-4 w-4" />
                <span>
                  {canAcknowledge ? t("packet.acknowledge") : t("packet.acknowledged")}
                </span>
              </Button>
              <Button type="button" disabled={isOpeningRecord} onClick={onOpenRecord}>
                <FolderOpen className="h-4 w-4" />
                <span>
                  {isOpeningRecord ? t("packet.openingRecord") : t("packet.openFullRecord")}
                </span>
              </Button>
            </div>

            <form onSubmit={handleSubmitResponse} className="space-y-3 border-t border-[var(--border)] pt-4">
              <p className="text-sm font-bold text-[var(--fg)]">{t("packet.respondHeading")}</p>
              <div className="space-y-1.5">
                <Label htmlFor="doc-resp">{t("packet.doctorResponse")}</Label>
                <Textarea
                  id="doc-resp"
                  required
                  value={doctorResponse}
                  onChange={(e) => setDoctorResponse(e.target.value)}
                  placeholder={t("packet.doctorResponsePlaceholder")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="asha-advice">{t("packet.adviceForAsha")}</Label>
                <Textarea
                  id="asha-advice"
                  value={adviceForAsha}
                  onChange={(e) => setAdviceForAsha(e.target.value)}
                  placeholder={t("packet.adviceForAshaPlaceholder")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="followup-days">{t("packet.followUpDays")}</Label>
                <Input
                  id="followup-days"
                  type="number"
                  min={1}
                  max={90}
                  value={followUpDays}
                  onChange={(e) => setFollowUpDays(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" className="flex-1" disabled={isResponding}>
                  <Send className="h-4 w-4" />
                  <span>{t("packet.sendResponse")}</span>
                </Button>
                {canClose && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isClosing}
                    onClick={onClose}
                  >
                    <XCircle className="h-4 w-4" />
                    <span>{t("packet.closeReferral")}</span>
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
