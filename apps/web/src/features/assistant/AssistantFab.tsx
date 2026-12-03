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
      className="fixed right-4 bottom-24 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#0F766E] px-4 py-3 text-sm font-bold text-white shadow-lg ring-2 ring-white/40 transition-transform hover:scale-105 hover:bg-[#0D625B] md:bottom-6"
    >
      <Mic className="h-5 w-5" />
      <span className="hidden sm:inline">{t("fabLabel")}</span>
    </Link>
  );
}
