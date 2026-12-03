import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { LanguageSwitcher, ShaderBackground, ThemeToggle } from "@/components/common";
import { useTheme } from "@/app/theme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm, resolvePostLoginPath, type LoginTab } from "@/features/auth/LoginForm";

export function LoginPage() {
  const { me, status } = useAuth();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");
  const [params] = useSearchParams();

  if (status === "authenticated" && me) {
    return <Navigate to={resolvePostLoginPath(me)} replace />;
  }

  const asParam = params.get("as");
  const roleParam = params.get("role");
  const initialTab: LoginTab =
    asParam === "admin" || roleParam === "admin"
      ? "admin"
      : roleParam === "asha"
        ? "asha"
        : "citizen_doctor";

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
        <div aria-hidden="true" className="ambient-grid pointer-events-none absolute inset-0" />
      </div>

      <div className="mb-5 flex w-full max-w-md items-center justify-between gap-2">
        <Link
          to="/"
          className="morphism-clay inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-xs font-bold tracking-wider uppercase text-[var(--fg)] hover:border-[var(--primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>{tc("backToHome")}</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="font-display text-2xl uppercase">{t("login.title")}</CardTitle>
          <CardDescription>{t("login.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm initialTab={initialTab} />
        </CardContent>
      </Card>
    </div>
  );
}
