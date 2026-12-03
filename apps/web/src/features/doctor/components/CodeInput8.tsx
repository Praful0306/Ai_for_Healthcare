import { useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface CodeInput8Props {
  onSubmit: (code: string) => void;
  isPending?: boolean;
  errorMessage?: string | null;
  initialCode?: string;
}

const LENGTH = 8;

function sanitizeChars(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function CodeInput8({
  onSubmit,
  isPending = false,
  errorMessage,
  initialCode = "",
}: CodeInput8Props) {
  const t = useT("doctor");
  const [chars, setChars] = useState<string[]>(() => {
    const clean = sanitizeChars(initialCode).slice(0, LENGTH);
    return Array.from({ length: LENGTH }, (_, i) => clean[i] ?? "");
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!initialCode) return;
    const clean = sanitizeChars(initialCode).slice(0, LENGTH);
    setChars(Array.from({ length: LENGTH }, (_, i) => clean[i] ?? ""));
  }, [initialCode]);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(LENGTH - 1, index));
    inputRefs.current[clamped]?.focus();
  };

  const handleChange = (index: number, raw: string) => {
    setLocalError(null);
    const cleaned = sanitizeChars(raw);
    if (!cleaned) {
      setChars((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const next = Array.from({ length: LENGTH }, (_, i) => cleaned[i] ?? "");
      setChars(next);
      focusBox(Math.min(LENGTH - 1, cleaned.length - 1));
      return;
    }

    setChars((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (chars[index]) {
        setChars((prev) => {
          const next = [...prev];
          next[index] = "";
          return next;
        });
      } else if (index > 0) {
        focusBox(index - 1);
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      focusBox(index - 1);
    } else if (e.key === "ArrowRight" && index < LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = sanitizeChars(e.clipboardData.getData("text")).slice(0, LENGTH);
    if (!pasted) return;
    setLocalError(null);
    setChars(Array.from({ length: LENGTH }, (_, i) => pasted[i] ?? ""));
    focusBox(Math.min(LENGTH - 1, pasted.length - 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = chars.join("");
    if (code.length < LENGTH) {
      setLocalError(t("access.incompleteError"));
      return;
    }
    setLocalError(null);
    onSubmit(code);
  };

  const shownError = localError ?? errorMessage;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-[var(--fg)]">{t("access.codeLabel")}</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {chars.map((char, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={8}
              value={char}
              aria-label={t("access.boxAriaLabel", { index: idx + 1 })}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              className={cn(
                "h-14 w-full rounded-[10px] border border-[var(--border)] bg-[var(--card-solid)] text-center font-mono text-2xl font-extrabold uppercase text-[var(--fg)] shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
                char && "border-[var(--primary)]/60 bg-[var(--primary)]/5",
              )}
            />
          ))}
        </div>
        <p className="text-xs text-[var(--muted)]">{t("access.pasteHint")}</p>
      </div>

      {shownError && (
        <p role="alert" className="rounded-[10px] border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
          {shownError}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        <KeyRound className="h-5 w-5" />
        <span>{isPending ? t("access.submitting") : t("access.submit")}</span>
      </Button>
    </form>
  );
}
