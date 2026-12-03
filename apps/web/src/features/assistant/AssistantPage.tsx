import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  PhoneCall,
  Send,
  Square,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AssistantConfirmResponse,
  AssistantProposedAction,
  AssistantTurnResponse,
} from "@contracts";
import { apiFetch, getAccessToken } from "@/lib/http";
import { getAppLanguage, useT } from "@/lib/i18n";
import { EmptyState, PageHeader, RiskBanner } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  audioUrl?: string | null;
  emergency?: boolean;
  triage?: AssistantTurnResponse["triage"];
}

export function AssistantPage() {
  const t = useT("assistant");
  const lang = getAppLanguage();

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [pendingAction, setPendingAction] = useState<AssistantProposedAction | null>(null);
  const [degradedReason, setDegradedReason] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const handleTurnResult = (res: AssistantTurnResponse) => {
    if (res.degraded_reason) setDegradedReason(res.degraded_reason);
    setTurns((prev) => [
      ...prev.filter((item) => item.id !== "pending-voice"),
      ...(res.transcript
        ? [{ id: `u-${Date.now()}`, role: "user" as const, text: res.transcript }]
        : []),
      {
        id: `a-${Date.now()}`,
        role: "assistant" as const,
        text: res.reply_text,
        audioUrl: res.reply_audio_url,
        emergency: res.emergency,
        triage: res.triage,
      },
    ]);
    if (res.requires_confirmation && res.proposed_action) {
      setPendingAction(res.proposed_action);
    } else {
      setPendingAction(null);
    }
  };

  const textMutation = useMutation({
    mutationFn: (text: string) =>
      apiFetch<AssistantTurnResponse>("POST", "/assistant/turn", {
        text,
        language: lang,
      }),
    onSuccess: handleTurnResult,
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("micDenied"));
    },
  });

  const audioMutation = useMutation({
    mutationFn: (blob: Blob) => {
      const form = new FormData();
      form.append("audio", blob, "voice.webm");
      form.append("language", lang);
      return apiFetch<AssistantTurnResponse>("POST", "/assistant/turn", undefined, { form });
    },
    onSuccess: handleTurnResult,
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("micDenied"));
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (actionId: string) =>
      apiFetch<AssistantConfirmResponse>("POST", `/assistant/confirm/${actionId}`),
    onSuccess: (res) => {
      toast.success(res.message || t("confirmedToast"));
      setPendingAction(null);
      setTurns((prev) => [
        ...prev,
        { id: `c-${Date.now()}`, role: "assistant", text: res.message },
      ]);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("micDenied"));
    },
  });

  const playReplyAudio = async (turn: ChatTurn) => {
    if (turn.audioUrl) {
      try {
        const token = getAccessToken();
        const res = await fetch(turn.audioUrl, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
        });
        if (res.ok) {
          const blob = await res.blob();
          if (blob.size > 0) {
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audio.onended = () => URL.revokeObjectURL(url);
            await audio.play();
            return;
          }
        }
      } catch {
        // Fall back to browser speechSynthesis
      }
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(turn.text);
      utter.lang = lang === "kn" ? "kn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
      window.speechSynthesis.speak(utter);
    }
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error(t("micDenied"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size > 0) audioMutation.mutate(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      toast.error(t("micDenied"));
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const sendText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setInput("");
    textMutation.mutate(trimmed);
  };

  const busy = textMutation.isPending || audioMutation.isPending;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      {degradedReason && (
        <div className="rounded-[10px] border border-[#CA8A04]/40 bg-[#CA8A04]/10 px-4 py-2 text-xs font-semibold text-[#CA8A04]">
          {t("degradedBanner", { reason: degradedReason })}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(["nextAppt", "ashaVisit", "doctorAdvice", "symptomCheck"] as const).map((key) => {
          const prompt = t(`quickPrompts.${key}`);
          return (
            <Button
              key={key}
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => sendText(prompt)}
            >
              {prompt}
            </Button>
          );
        })}
      </div>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          {turns.length === 0 ? (
            <EmptyState
              icon={<Mic className="h-6 w-6" />}
              title={t("emptyTitle")}
              hint={t("emptyHint")}
            />
          ) : (
            <div className="space-y-3">
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={
                    turn.role === "user"
                      ? "ml-auto max-w-[85%] rounded-2xl bg-[var(--primary)] px-4 py-3 text-sm text-[var(--primary-fg)]"
                      : "mr-auto max-w-[90%] space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--fg)]"
                  }
                >
                  <p>{turn.text}</p>
                  {turn.role === "assistant" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void playReplyAudio(turn)}
                      >
                        <Volume2 className="h-4 w-4" />
                        <span>{t("playAudio")}</span>
                      </Button>
                    </div>
                  )}
                  {turn.emergency && (
                    <div className="rounded-[10px] border-2 border-[#DC2626] bg-[#DC2626]/10 p-3 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-[#DC2626]">
                        <AlertTriangle className="h-4 w-4" />
                        <span>{t("emergencyTitle")}</span>
                      </div>
                      <p className="text-xs text-[var(--fg)]">{t("emergencyHint")}</p>
                      <Button asChild variant="destructive" size="sm">
                        <a href="tel:108">
                          <PhoneCall className="h-4 w-4" />
                          <span>{t("call108")}</span>
                        </a>
                      </Button>
                    </div>
                  )}
                  {turn.triage && <RiskBanner result={turn.triage} />}
                </div>
              ))}
            </div>
          )}

          {pendingAction && (
            <div className="rounded-[12px] border border-[var(--primary)]/40 bg-[var(--primary)]/10 p-4 space-y-3">
              <div className="flex items-center gap-2 font-bold text-[var(--fg)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--primary)]" />
                <span>{t("confirmHeading")}</span>
              </div>
              <p className="text-sm text-[var(--fg)]">{pendingAction.summary}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate(pendingAction.action_id)}
                >
                  {confirmMutation.isPending ? t("confirming") : t("confirmBtn")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPendingAction(null)}
                >
                  {t("cancelBtn")}
                </Button>
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendText(input);
            }}
            className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]"
          >
            <Button
              type="button"
              variant={recording ? "destructive" : "outline"}
              onMouseDown={() => void startRecording()}
              onMouseUp={stopRecording}
              onTouchStart={() => void startRecording()}
              onTouchEnd={stopRecording}
              onClick={() => {
                if (recording) stopRecording();
              }}
              aria-label={recording ? t("recording") : t("holdToTalk")}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{recording ? t("recording") : t("holdToTalk")}</span>
            </Button>

            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("placeholder")}
              className="flex-1 min-w-[200px]"
              disabled={busy}
            />

            <Button type="submit" disabled={busy || !input.trim()}>
              <Send className="h-4 w-4" />
              <span>{busy ? t("sending") : t("send")}</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
