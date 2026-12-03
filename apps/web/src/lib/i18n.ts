import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { getAppLanguage, i18n, setAppLanguage, SUPPORTED_LANGS } from "@/lib/i18n-core";

export function useT(ns: string) {
  const { t } = useTranslation(ns);
  return useCallback(
    (key: string, vars?: Record<string, string | number>) => t(key, vars),
    [t],
  );
}

export { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
export { getAppLanguage, i18n, setAppLanguage, SUPPORTED_LANGS };
