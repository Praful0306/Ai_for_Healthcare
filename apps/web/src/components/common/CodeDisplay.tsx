import { useEffect, useState } from "react";
import { Check, Copy, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { fmtCountdown } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface CodeDisplayProps {
  code: string;
  expiresAt: string;
  onReadAloud?: () => void;
  className?: string;
}

export function CodeDisplay({
  code,
  expiresAt,
  onReadAloud,
  className,
}: CodeDisplayProps) {
  const t = useT("common");
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );

  useEffect(() => {
    const update = () => {
      setSecondsLeft(
        Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)),
      );
    };
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(t("copied"));
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className={cn(
        "glass-card flex flex-col items-center gap-3 border-dashed border-[var(--border-strong)] p-5 text-center",
        className,
      )}
    >
      <div className="font-mono text-3xl font-extrabold tracking-[0.22em] text-[var(--primary)] tabular-nums sm:text-4xl">
        {code}
      </div>
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
        {secondsLeft > 0
          ? t("expiresIn", { time: fmtCountdown(secondsLeft) })
          : t("expired")}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
          {copied ? <Check className="h-4 w-4 text-[#16A34A]" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? t("copied") : t("copy")}</span>
        </Button>
        {onReadAloud && (
          <Button type="button" variant="secondary" size="sm" onClick={onReadAloud}>
            <Volume2 className="h-4 w-4" />
            <span>{t("readAloud")}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
