import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Lang, Me, Ok, PreferencesUpdate, VoiceGenderPref } from "@contracts";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiClientError } from "@/lib/http";
import { setAppLanguage, useT } from "@/lib/i18n";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function SettingsPage() {
  const { me, refreshMe, logout } = useAuth();
  const t = useT("citizen");
  const tc = useT("common");
  const ta = useT("auth");
  const navigate = useNavigate();

  const [lang, setLang] = useState<Lang>(me?.preferences.preferred_language ?? "en");
  const [hasSmartphone, setHasSmartphone] = useState(me?.preferences.has_smartphone ?? true);
  const [allowAiCalls, setAllowAiCalls] = useState(me?.preferences.allow_ai_calls ?? true);
  const [callStart, setCallStart] = useState(me?.preferences.call_window_start ?? "09:00");
  const [callEnd, setCallEnd] = useState(me?.preferences.call_window_end ?? "19:00");
  const [voiceGender, setVoiceGender] = useState<VoiceGenderPref>(
    me?.preferences.voice_gender_pref ?? "female",
  );
  const [notifyPush, setNotifyPush] = useState(me?.preferences.notify_push ?? false);

  const saveMutation = useMutation({
    mutationFn: (payload: PreferencesUpdate) =>
      apiFetch<Me>("PATCH", "/me/preferences", payload),
    onSuccess: async () => {
      await setAppLanguage(lang);
      await refreshMe();
      toast.success(t("settings.saved"));
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    },
  });

  const handleTogglePush = async (checked: boolean) => {
    setNotifyPush(checked);
    if (!checked) return;
    try {
      await apiFetch<{ key: string }>("GET", "/push/vapid-public-key");
      await apiFetch<Ok>("POST", "/push/subscribe", {
        endpoint: "https://push.sahayak.local/mock",
        p256dh: "mock-key",
        auth: "mock-auth",
      });
      toast.success(t("settings.pushEnabled"));
    } catch {
      // Push subscription optional in non-push browsers
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <Label>{t("settings.language")}</Label>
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

          <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--border)] p-4">
            <Label>{t("settings.hasSmartphone")}</Label>
            <Switch checked={hasSmartphone} onCheckedChange={setHasSmartphone} />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--border)] p-4">
            <Label>{t("settings.allowAiCalls")}</Label>
            <Switch checked={allowAiCalls} onCheckedChange={setAllowAiCalls} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("settings.callWindow")}</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="time"
                  value={callStart}
                  onChange={(e) => setCallStart(e.target.value)}
                />
                <Input
                  type="time"
                  value={callEnd}
                  onChange={(e) => setCallEnd(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t("settings.voiceGender")}</Label>
              <Select
                value={voiceGender}
                onValueChange={(v) => setVoiceGender(v as VoiceGenderPref)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">{ta("onboarding.voiceFemale")}</SelectItem>
                  <SelectItem value="male">{ta("onboarding.voiceMale")}</SelectItem>
                  <SelectItem value="none">{ta("onboarding.voiceNone")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--border)] p-4">
            <Label>{t("settings.pushNotify")}</Label>
            <Switch checked={notifyPush} onCheckedChange={(v) => void handleTogglePush(v)} />
          </div>

          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <Button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() =>
                saveMutation.mutate({
                  preferred_language: lang,
                  has_smartphone: hasSmartphone,
                  allow_ai_calls: allowAiCalls,
                  call_window_start: callStart,
                  call_window_end: callEnd,
                  voice_gender_pref: voiceGender,
                  notify_push: notifyPush,
                })
              }
            >
              {t("settings.save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void logout().then(() => navigate("/login", { replace: true }))}
            >
              {tc("logout")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
