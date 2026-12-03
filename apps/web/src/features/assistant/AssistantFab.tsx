import { Mic } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";

export default function AssistantFab() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const t = useT("assistant");
  const target = me?.role === "asha" ? "/a/assistant" : "/c/assistant";

  if (pathname.endsWith("/assistant")) return null;

  return (
    <Link
      to={target}
      aria-label={t("fabLabel")}
      className="fixed right-4 bottom-24 z-40 inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-gradient-to-b from-[#38BDF8] to-[#0891B2] px-4 py-3 text-sm font-bold text-[#04101B] shadow-[0_14px_30px_-8px_rgba(34,211,238,0.52),inset_0_1px_0_rgba(255,255,255,0.45)] transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-105 lg:bottom-6"
    >
      <Mic className="h-4 w-4 shrink-0" />
      <span className="hidden whitespace-nowrap sm:inline">{t("fabLabel")}</span>
    </Link>
  );
}
