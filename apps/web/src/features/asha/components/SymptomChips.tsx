import { useMemo, useState } from "react";
import { Activity, Check, Search } from "lucide-react";
import rulesJson from "@rules/rules.json";
import type { Lang, SymptomCode } from "@contracts";
import { getAppLanguage, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { CATEGORY_ICONS } from "@/features/asha/utils";

interface RuleSymptomEntry {
  category: string;
  labels: Record<Lang, string>;
  synonyms: Record<Lang, string[]>;
}

const SYMPTOMS_MAP = rulesJson.symptoms as Record<SymptomCode, RuleSymptomEntry>;
const ALL_ENTRIES = Object.entries(SYMPTOMS_MAP) as [SymptomCode, RuleSymptomEntry][];
const CATEGORIES = Array.from(new Set(ALL_ENTRIES.map(([, meta]) => meta.category)));

export interface SymptomChipsProps {
  selected: SymptomCode[];
  onToggle: (code: SymptomCode) => void;
  lang?: Lang;
}

export function SymptomChips({ selected, onToggle, lang }: SymptomChipsProps) {
  const t = useT("asha");
  const activeLang = lang ?? getAppLanguage();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_ENTRIES.filter(([code, meta]) => {
      if (category !== "all" && meta.category !== category) return false;
      if (!q) return true;
      const labelLocal = meta.labels[activeLang]?.toLowerCase() ?? "";
      const labelEn = meta.labels.en?.toLowerCase() ?? "";
      const synsLocal = (meta.synonyms[activeLang] ?? []).join(" ").toLowerCase();
      const synsEn = (meta.synonyms.en ?? []).join(" ").toLowerCase();
      return (
        code.toLowerCase().includes(q) ||
        labelLocal.includes(q) ||
        labelEn.includes(q) ||
        synsLocal.includes(q) ||
        synsEn.includes(q)
      );
    });
  }, [search, category, activeLang]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--muted)]" />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("wizard.searchSymptoms")}
          aria-label={t("wizard.searchSymptoms")}
          className="pl-11 text-base"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={cn(
            "min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors cursor-pointer",
            category === "all"
              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
              : "border-[var(--border)] bg-[var(--card)] text-[var(--fg)]",
          )}
        >
          {t("wizard.allCategories")}
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={cn(
              "min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors cursor-pointer",
              category === cat
                ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)]"
                : "border-[var(--border)] bg-[var(--card)] text-[var(--fg)]",
            )}
          >
            {t(`wizard.categories.${cat}`)}
          </button>
        ))}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {filtered.map(([code, meta]) => {
          const isSelected = selected.includes(code);
          const Icon = CATEGORY_ICONS[meta.category] ?? Activity;
          const label = meta.labels[activeLang] ?? meta.labels.en;

          return (
            <button
              key={code}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggle(code)}
              className={cn(
                "flex min-h-14 items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-all cursor-pointer",
                isSelected
                  ? "border-[var(--primary)] bg-[var(--primary)]/14 text-[var(--fg)] shadow-sm ring-1 ring-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--fg)] hover:border-[var(--primary)]/50",
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    isSelected
                      ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                      : "bg-[var(--primary)]/12 text-[var(--primary)]",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold leading-snug">{label}</span>
              </span>
              {isSelected && <Check className="h-5 w-5 shrink-0 text-[var(--primary)]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
