import { useEffect, useRef, useState } from "react";
import { Clock, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { fmtCountdown } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface GrantCountdownProps {
  expiresAt: string;
  onExpired?: () => void;
  showExpiredCard?: boolean;
  className?: string;
}

function calcRemainingSeconds(expiresAt: string): number {
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.floor((target - Date.now()) / 1000));
}

export function GrantCountdown({
  expiresAt,
  onExpired,
  showExpiredCard = false,
  className,
}: GrantCountdownProps) {
  const t = useT("doctor");
  const [secondsLeft, setSecondsLeft] = useState(() => calcRemainingSeconds(expiresAt));
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
    const sync = () => {
      const next = calcRemainingSeconds(expiresAt);
      setSecondsLeft(next);
      if (next <= 0 && !firedRef.current) {
        firedRef.current = true;
        onExpired?.();
      }
    };
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpired]);

  if (secondsLeft <= 0) {
    if (!showExpiredCard) {
      return (
        <div
          role="status"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border border-[#DC2626]/40 bg-[#DC2626]/12 px-3 py-1 text-xs font-bold text-[#DC2626]",
            className,
          )}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>{t("countdown.expiredTitle")}</span>
        </div>
      );
    }

    return (
      <div
        role="alert"
        className={cn(
          "glass-card space-y-3 border-2 border-[#DC2626]/50 bg-[#DC2626]/10 p-5",
          className,
        )}
      >
        <div className="flex items-center gap-2 text-[#B91C1C] dark:text-[#FCA5A5]">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <h2 className="text-lg font-bold">{t("countdown.expiredTitle")}</h2>
        </div>
        <p className="text-sm text-[var(--fg)]">{t("countdown.expiredBody")}</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/d/access">{t("countdown.reenterCode")}</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/d/grants">{t("countdown.backToGrants")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={cn(
        "glass-card inline-flex items-center gap-2 border-[var(--primary)]/40 bg-[var(--primary)]/10 px-4 py-2 text-sm font-bold text-[var(--primary)] tabular-nums",
        className,
      )}
    >
      <Clock className="h-4 w-4 shrink-0" />
      <span>{t("countdown.active", { time: fmtCountdown(secondsLeft) })}</span>
    </div>
  );
}
