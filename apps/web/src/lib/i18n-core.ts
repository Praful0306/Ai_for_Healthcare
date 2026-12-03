import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import type { Lang } from "@contracts";

const STORAGE_KEY = "sahayak_lang";
const SUPPORTED_LANGS: readonly Lang[] = ["en", "kn", "hi"];

const localeModules = import.meta.glob<{ default: Record<string, unknown> }>(
  "/src/locales/*/*.json",
  { eager: true },
);

const resources: Record<string, Record<string, Record<string, unknown>>> = {
  en: {},
  kn: {},
  hi: {},
};

for (const [filePath, mod] of Object.entries(localeModules)) {
  const match = filePath.match(/\/locales\/([^/]+)\/([^/]+)\.json$/);
  if (!match) continue;
  const [, lng, ns] = match;
  if (!resources[lng]) resources[lng] = {};
  resources[lng][ns] = mod.default;
}

function detectInitialLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as Lang | null;
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    // Ignore storage access restrictions
  }
  return "en";
}

const initialLang = detectInitialLang();

const allNamespaces = Array.from(
  new Set(Object.values(resources).flatMap((langMap) => Object.keys(langMap))),
);

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: initialLang,
    fallbackLng: "en",
    defaultNS: "common",
    ns: allNamespaces,
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
  });
}

if (typeof document !== "undefined") {
  document.documentElement.lang = initialLang;
}

export function getAppLanguage(): Lang {
  const current = i18n.language as Lang;
  return SUPPORTED_LANGS.includes(current) ? current : "en";
}

export async function setAppLanguage(lang: Lang): Promise<void> {
  if (!SUPPORTED_LANGS.includes(lang)) return;
  await i18n.changeLanguage(lang);
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage access restrictions
    }
  }
}

export { i18n, SUPPORTED_LANGS };
