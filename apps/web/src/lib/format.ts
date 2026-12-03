import type { Lang } from "@contracts";

const INTL_LOCALES: Record<Lang, string> = {
  en: "en-IN",
  hi: "hi-IN",
  kn: "kn-IN",
};

const TZ = "Asia/Kolkata";

export function fmtDateTime(iso: string, lang: Lang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALES[lang] ?? "en-IN", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function fmtDate(iso: string, lang: Lang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALES[lang] ?? "en-IN", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function fmtRelative(iso: string, lang: Lang): string {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return iso;
  const diffSec = Math.round((target - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALES[lang] ?? "en-IN", {
    numeric: "auto",
  });

  if (abs < 60) return rtf.format(diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) return rtf.format(diffHour, "hour");
  const diffDay = Math.round(diffHour / 24);
  return rtf.format(diffDay, "day");
}

export function maskPhone(p: string | null): string {
  if (!p) return "—";
  const digits = p.replace(/\s+/g, "");
  if (digits.length <= 4) return "****";
  const prefix = digits.startsWith("+") ? digits.slice(0, 3) : "";
  const body = prefix ? digits.slice(3) : digits;
  if (body.length <= 4) return `${prefix}${"*".repeat(body.length)}`;
  return `${prefix}${body.slice(0, 2)}${"*".repeat(Math.max(2, body.length - 4))}${body.slice(-2)}`;
}

export function fmtCountdown(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const totalMins = Math.floor(seconds / 60);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
