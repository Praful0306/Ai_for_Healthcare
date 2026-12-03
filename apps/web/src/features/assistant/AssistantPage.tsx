import { useEffect, useRef, useState } from "react";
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
  Lang,
} from "@contracts";
import { apiFetch, getAccessToken } from "@/lib/http";
import { getAppLanguage, useT } from "@/lib/i18n";
import { EmptyState, MotionPage, PageHeader, RiskBanner } from "@/components/common";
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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function toBcp47(lang: Lang): string {
  if (lang === "kn") return "kn-IN";
  if (lang === "hi") return "hi-IN";
  return "en-IN";
}

export function AssistantPage() {
  const t = useT("assistant");
  const tc = useT("common");
  const lang = getAppLanguage();

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [pendingAction, setPendingAction] = useState<AssistantProposedAction | null>(null);
  const [degradedReason, setDegradedReason] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const spokenRef = useRef("");
  const usingSpeechRef = useRef(false);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    return () => {
      try {
        speechRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
    };
  }, []);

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
      utter.lang = toBcp47(lang);
      window.speechSynthesis.speak(utter);
    }
  };

  const sendText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setInput("");
    setLiveTranscript("");
    textMutation.mutate(trimmed);
  };

  const startRecording = async () => {
    if (recording) {
      stopRecording();
      return;
    }

    spokenRef.current = "";
    setLiveTranscript("");

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = toBcp47(lang);
        recognition.continuous = true;
        recognition.interimResults = true;
        usingSpeechRef.current = true;

        recognition.onresult = (event) => {
          let assembled = "";
          for (let i = 0; i < event.results.length; i += 1) {
            assembled += `${event.results[i][0]?.transcript ?? ""} `;
          }
          const clean = assembled.trim();
          spokenRef.current = clean;
          setLiveTranscript(clean);
          setInput(clean);
        };

        recognition.onerror = (ev) => {
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            toast.error(t("micDenied"));
            setRecording(false);
          }
        };

        recognition.onend = () => {
          setRecording(false);
        };

        speechRef.current = recognition;
        recognition.start();
        setRecording(true);
        return;
      } catch {
        usingSpeechRef.current = false;
      }
    }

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
      usingSpeechRef.current = false;
      rec.start();
      setRecording(true);
    } catch {
      toast.error(t("micDenied"));
    }
  };

  const stopRecording = () => {
    setRecording(false);

    if (usingSpeechRef.current && speechRef.current) {
      try {
        speechRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRef.current = null;
      const finalSpoken = spokenRef.current.trim();
      if (finalSpoken) {
        sendText(finalSpoken);
      } else {
        toast.info(t("noSpeechHeard"));
      }
      return;
    }

    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const busy = textMutation.isPending || audioMutation.isPending;

  return (
    <MotionPage className="mx-auto max-w-3xl">
      <PageHeader eyebrow={tc("roles.citizen")} title={t("title")} subtitle={t("subtitle")} />

      {degradedReason && (
        <div className="morphism-molten rounded-[12px] px-4 py-2 text-xs font-semibold text-[#F59E0B]">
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
              className="morphism-clay-btn"
              disabled={busy}
              onClick={() => sendText(prompt)}
            >
              {prompt}
            </Button>
          );
        })}
      </div>

      <Card className="morphism-glass">
        <CardContent className="space-y-4 p-4 sm:p-6">
          {recording && (
            <div className="morphism-molten flex items-center justify-between gap-3 rounded-[14px] px-4 py-3">
              <div className="space-y-1">
                <p className="text-xs font-bold tracking-wider uppercase text-[#F59E0B]">
                  {t("listeningBanner")}
                </p>
                {liveTranscript && (
                  <p className="text-sm font-semibold text-[var(--fg)]">{liveTranscript}</p>
                )}
              </div>
              <div aria-hidden="true" className="flex items-end gap-1 h-5">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className="w-1 rounded-full bg-[#F59E0B] animate-pulse"
                    style={{
                      height: `${10 + (bar % 2) * 8}px`,
                      animationDelay: `${bar * 140}ms`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {turns.length === 0 ? (
            <EmptyState
              icon={<Mic className="h-6 w-6" />}
              title={t("emptyTitle")}
              hint={t("emptyHint")}
              className="border-0 bg-transparent py-8 shadow-none"
            />
          ) : (
            <div className="space-y-3">
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={
                    turn.role === "user"
                      ? "ml-auto max-w-[85%] rounded-2xl border border-[#22D3EE]/35 bg-gradient-to-br from-[#0E7490] to-[#0D9488] px-4 py-3 text-sm font-medium text-white shadow-md"
                      : "morphism-clay mr-auto max-w-[90%] space-y-2 rounded-2xl px-4 py-3.5 text-sm text-[var(--fg)]"
                  }
                >
                  <p>{turn.text}</p>
                  {turn.role === "assistant" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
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
                    <div className="space-y-2 rounded-[10px] border-2 border-[#EF4444] bg-[#EF4444]/12 p-3">
                      <div className="flex items-center gap-2 font-bold text-[#EF4444]">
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
            <div className="morphism-molten space-y-3 rounded-[14px] p-4">
              <div className="flex items-center gap-2 font-bold text-[var(--fg)]">
                <CheckCircle2 className="h-4 w-4 text-[#F59E0B]" />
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
            className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3"
          >
            <Button
              type="button"
              variant={recording ? "destructive" : "accent"}
              onClick={() => void startRecording()}
              aria-label={recording ? t("recording") : t("holdToTalk")}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{recording ? t("recording") : t("holdToTalk")}</span>
            </Button>

            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("placeholder")}
              className="min-w-[200px] flex-1"
              disabled={busy}
            />

            <Button type="submit" disabled={busy || !input.trim()}>
              <Send className="h-4 w-4" />
              <span>{busy ? t("sending") : t("send")}</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </MotionPage>
  );
}
