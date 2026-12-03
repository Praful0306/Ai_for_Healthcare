import { AlertTriangle, RefreshCw } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  const t = useT("common");
  const message =
    error instanceof Error && error.message ? error.message : t("errorGeneric");

  return (
    <div
      role="alert"
      className={cn(
        "glass-card flex flex-col items-center justify-center gap-3 border-[#DC2626]/35 px-6 py-8 text-center",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DC2626]/12 text-[#DC2626]">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="max-w-md text-sm font-semibold text-[var(--fg)]">{message}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          <span>{t("retry")}</span>
        </Button>
      )}
    </div>
  );
}
