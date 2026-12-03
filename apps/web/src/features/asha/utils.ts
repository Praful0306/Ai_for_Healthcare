import {
  Activity,
  Baby,
  Bone,
  Brain,
  Droplets,
  Ear,
  HeartPulse,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Thermometer,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Lang } from "@contracts";

const SPEECH_LANG_MAP: Record<Lang, string> = {
  en: "en-IN",
  kn: "kn-IN",
  hi: "hi-IN",
};

export function speakText(text: string, lang: Lang, onEnd?: () => void): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LANG_MAP[lang] ?? "en-IN";
    utterance.rate = 0.95;
    if (onEnd) {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis cancellation issues
  }
}

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  general: Thermometer,
  maternal: Baby,
  neuro: Brain,
  respiratory: Wind,
  cardio_resp: HeartPulse,
  gi: Stethoscope,
  hydration: Droplets,
  hematologic: Activity,
  hepatic: Activity,
  musculoskeletal: Bone,
  skin: Sparkles,
  endocrine: Activity,
  ent: Ear,
  trauma: ShieldAlert,
};

export function extractQrHealthOrAccessCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = JSON.parse(trimmed) as { code?: string; health_id?: string };
    if (parsed.code) return parsed.code.trim();
    if (parsed.health_id) return parsed.health_id.trim();
  } catch {
    // Raw string QR payload
  }
  if (trimmed.includes("code=")) {
    const u = new URL(trimmed, "https://sahayak.local");
    return (u.searchParams.get("code") ?? trimmed).trim();
  }
  return trimmed;
}
