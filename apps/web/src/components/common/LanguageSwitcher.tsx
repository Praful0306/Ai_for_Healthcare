import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Lang } from "@contracts";
import { apiFetch } from "@/lib/http";
import { getAppLanguage, setAppLanguage, SUPPORTED_LANGS } from "@/lib/i18n-core";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const LANG_LABELS: Record<Lang, string> = {
  kn: "ಕನ್ನಡ",
  hi: "हिन्दी",
  en: "English",
};

export interface LanguageSwitcherProps {
  className?: string;
  compact?: boolean;
  syncProfile?: boolean;
}

export function LanguageSwitcher({
  className,
  compact = false,
  syncProfile = false,
}: LanguageSwitcherProps) {
  const { i18n } = useTranslation();
  const current = (SUPPORTED_LANGS.includes(i18n.language as Lang)
    ? i18n.language
    : getAppLanguage()) as Lang;

  const handleChange = async (value: string) => {
    const next = value as Lang;
    await setAppLanguage(next);
    if (syncProfile) {
      try {
        await apiFetch("PATCH", "/me/preferences", { preferred_language: next });
      } catch {
        // Ignore preference sync errors when anonymous or offline
      }
    }
  };

  return (
    <Select value={current} onValueChange={(v) => void handleChange(v)}>
      <SelectTrigger
        aria-label="Language"
        className={cn(
          "min-h-9 gap-1 rounded-full border-[var(--border)] bg-[var(--card)] text-xs font-semibold sm:min-h-10 sm:gap-1.5 sm:text-sm",
          compact ? "w-auto min-w-[68px] px-2 sm:min-w-[100px] sm:px-3" : "w-[140px] px-3",
          className,
        )}
      >
        <Globe className="h-4 w-4 shrink-0 text-[var(--primary)]" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SUPPORTED_LANGS.map((code) => (
          <SelectItem key={code} value={code}>
            {LANG_LABELS[code]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
