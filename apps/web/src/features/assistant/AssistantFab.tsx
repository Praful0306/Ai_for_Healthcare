import { Mic } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";

export default function AssistantFab() {
  const { me } = useAuth();
  const t = useT("assistant");
  const target = me?.role === "asha" ? "/a/assistant" : "/c/assistant";

  return (
    <Link
      to={target}
      aria-label={t("fabLabel")}
      className="fixed right-4 bottom-24 z-40 inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--primary)] px-4 py-3 text-sm font-bold text-[var(--primary-fg)] shadow-[0_14px_30px_-8px_rgba(34,195,178,0.45)] transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-105 lg:bottom-6"
    >
      <Mic className="h-4 w-4 shrink-0" />
      <span className="hidden whitespace-nowrap sm:inline">{t("fabLabel")}</span>
    </Link>
  );
}
