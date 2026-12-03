import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import type { Notification, Ok } from "@contracts";
import { useAuth } from "@/lib/auth";
import { fmtRelative } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { getAppLanguage } from "@/lib/i18n-core";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function NotificationBell() {
  const { status } = useAuth();
  const t = useT("common");
  const qc = useQueryClient();
  const lang = getAppLanguage();

  const { data: items = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<Notification[]>("GET", "/notifications"),
    enabled: status === "authenticated",
    refetchInterval: 30_000,
  });

  const markOne = useMutation({
    mutationFn: (id: string) => apiFetch<Ok>("POST", `/notifications/${id}/read`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAll = useMutation({
    mutationFn: () => apiFetch<Ok>("POST", "/notifications/read-all"),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const unreadCount = items.filter((n) => !n.read_at).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t("notifications")}
          className="relative rounded-full bg-[var(--card)]"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-bold text-white tabular-nums">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1">
          <DropdownMenuLabel className="p-0">{t("notifications")}</DropdownMenuLabel>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAll.mutate()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>{t("markAllRead")}</span>
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[var(--muted)]">
            {t("noNotifications")}
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {items.slice(0, 12).map((n) => (
              <DropdownMenuItem
                key={n.id}
                onSelect={() => {
                  if (!n.read_at) markOne.mutate(n.id);
                }}
                className="flex flex-col items-start gap-1 py-2.5"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--fg)]">{n.title}</span>
                  {!n.read_at && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--primary)]" />
                  )}
                </div>
                <p className="text-xs text-[var(--muted)] line-clamp-2">{n.body}</p>
                <span className="text-[10px] text-[var(--muted)]">
                  {fmtRelative(n.created_at, lang)}
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
