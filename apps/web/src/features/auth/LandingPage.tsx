import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, HeartHandshake, Stethoscope, UserRound } from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  LanguageSwitcher,
  LiquidGlassLogoReveal,
  LiquidGlassTabBar,
  ThemeToggle,
  type LiquidGlassTabItem,
} from "@/components/common";
import { useTheme } from "@/app/theme";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoginForm, type LoginTab } from "@/features/auth/LoginForm";
import { ParticleSceneCanvas } from "@/features/auth/ParticleSceneCanvas";

const PROTOCOLS_ROW_1 = [
  { name: "Malaria", role: "RDT + ACT" },
  { name: "Dengue", role: "NS1 + Platelets" },
  { name: "Tuberculosis", role: "NTEP / DOTS" },
  { name: "Maternal Care", role: "ANC + 108" },
];

const PROTOCOLS_ROW_2 = [
  { name: "Diabetes", role: "Glycemic Care" },
  { name: "Hypertension", role: "BP Red Flags" },
  { name: "Anaemia", role: "Hb + IFA" },
  { name: "Pneumonia", role: "SpO2 + IMNCI" },
];

export function LandingPage() {
  const t = useT("auth");
  const tc = useT("common");
  const { theme } = useTheme();
  const [introDone, setIntroDone] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [selectedRole, setSelectedRole] = useState("citizen");
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    if (introDone) return;
    const timer = window.setTimeout(() => setIntroDone(true), 1600);
    return () => window.clearTimeout(timer);
  }, [introDone]);

  const roleTabs: LiquidGlassTabItem[] = [
    { id: "citizen", label: tc("roles.citizen"), icon: <UserRound className="h-4 w-4" /> },
    { id: "asha", label: tc("roles.asha"), icon: <HeartHandshake className="h-4 w-4" /> },
    { id: "doctor", label: tc("roles.doctor"), icon: <Stethoscope className="h-4 w-4" /> },
  ];

  const handleRoleTabChange = (roleId: string) => {
    setSelectedRole(roleId);
    setLoginOpen(true);
  };

  const modalTab: LoginTab = selectedRole === "asha" ? "asha" : "citizen_doctor";

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <ParticleSceneCanvas ready={introDone} tone={theme} />
      <div
        aria-hidden="true"
        className="ambient-grid pointer-events-none fixed inset-0 z-0 opacity-65"
      />

      {!introDone && (
        <div
          role="status"
          aria-label={t("hero.loadingLabel")}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[var(--bg)]"
        >
          <LiquidGlassLogoReveal
            look={theme}
            className="h-52 w-52"
            speed={1.4}
            loop={false}
          />
          <p className="font-display text-lg font-semibold tracking-[0.22em] uppercase text-[var(--fg)]">
            {tc("appName")}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setIntroDone(true)}>
            {t("hero.skipIntro")}
          </Button>
        </div>
      )}

      <header className="glass-panel fixed top-0 right-0 left-0 z-40 border-x-0 border-t-0">
        <nav className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-xl font-extrabold tracking-[0.14em] uppercase text-[var(--fg)]"
          >
            <span>{tc("appName")}</span>
            <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]" />
          </Link>

          <div className="hidden lg:flex lg:w-[340px]">
            <LiquidGlassTabBar
              items={roleTabs}
              value={selectedRole}
              onChange={handleRoleTabChange}
              ariaLabel={t("login.subtitle")}
            />
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#protocols"
              className="hidden px-2 text-sm font-medium text-[var(--muted)] hover:text-[var(--fg)] md:inline-block"
            >
              {t("hero.protocols")}
            </a>
            <a
              href="#loop"
              className="hidden px-2 text-sm font-medium text-[var(--muted)] hover:text-[var(--fg)] md:inline-block"
            >
              {t("hero.guild")}
            </a>
            <LanguageSwitcher compact />
            <ThemeToggle />
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link to="/login">{t("hero.signIn")}</Link>
            </Button>
          </div>
        </nav>
      </header>

      <main className="relative z-10 pt-24">
        <section className="relative mx-auto flex min-h-[88vh] max-w-7xl flex-col justify-end px-4 pb-16 sm:px-6 lg:pb-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -left-16 h-[420px] w-[520px] rounded-full bg-[#22C3B2]/8 blur-[90px]"
          />
          <div className="relative max-w-4xl space-y-6">
            <h1 className="font-display text-5xl font-bold leading-[0.94] tracking-tight uppercase text-[var(--fg)] sm:text-7xl lg:text-8xl">
              {t("hero.headlineA")}{" "}
              <span className="text-outline">{t("hero.headlineOutline")}</span>{" "}
              <span className="text-[var(--primary)]">{t("hero.headlineB")}</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[var(--body)] sm:text-lg">
              {t("hero.subtitle")}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild size="lg">
                <Link to="/signup">
                  <span>{t("hero.getStarted")}</span>
                  <ArrowRight className="h-5 w-5" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/login">{t("hero.signIn")}</Link>
              </Button>
            </div>

            <div className="grid gap-4 border-t border-[var(--border)] pt-6 sm:grid-cols-3">
              <div className="glass-card glass-interactive p-5">
                <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[#0D6960] dark:text-[#22C3B2]">
                  {t("hero.pillar1Title")}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                  {t("hero.pillar1Desc")}
                </p>
              </div>
              <div className="glass-card glass-interactive p-5">
                <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[#9C6216] dark:text-[#DDB371]">
                  {t("hero.pillar2Title")}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                  {t("hero.pillar2Desc")}
                </p>
              </div>
              <div className="glass-card glass-interactive p-5">
                <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[#15803D] dark:text-[#34D399]">
                  {t("hero.pillar3Title")}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                  {t("hero.pillar3Desc")}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="protocols" className="border-t border-[var(--border)] py-20">
          <div className="overflow-hidden whitespace-nowrap pb-12">
            <div className="inline-flex animate-[marquee_28s_linear_infinite] gap-10 font-display text-6xl font-bold uppercase sm:text-8xl">
              <span className="text-outline">{t("hero.marquee")}</span>
              <span>{t("hero.marquee")}</span>
              <span className="text-outline">{t("hero.marquee")}</span>
              <span>{t("hero.marquee")}</span>
            </div>
          </div>

          <div className="mx-auto grid max-w-7xl gap-5 px-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
            {PROTOCOLS_ROW_1.map((item) => (
              <div key={item.name} className="glass-card p-5 transition-transform hover:-translate-y-1">
                <p className="font-display text-2xl font-bold uppercase text-[var(--primary)]">
                  {item.name}
                </p>
                <p className="mt-1 text-sm text-[var(--muted)]">{item.role}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="loop" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-xl text-center">
            <h2 className="font-display text-5xl font-bold leading-none uppercase sm:text-7xl">
              {t("hero.guildHeadingA")}
              <br />
              <span className="text-outline">{t("hero.guildHeadingOutline")}</span>
              <br />
              {t("hero.guildHeadingB")}
            </h2>
            <p className="mt-4 text-base text-[var(--body)]">{t("hero.guildDesc")}</p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROTOCOLS_ROW_2.map((item) => (
              <Link
                key={item.name}
                to="/login"
                className="glass-card flex items-center justify-between p-5 transition-colors hover:border-[var(--primary)]"
              >
                <div>
                  <p className="font-display text-xl font-bold uppercase text-[var(--fg)]">
                    {item.name}
                  </p>
                  <p className="text-xs text-[var(--muted)]">{item.role}</p>
                </div>
                <ArrowRight className="h-5 w-5 text-[var(--primary)]" />
              </Link>
            ))}
          </div>
        </section>
      </main>

      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent className="glass-card border-[var(--border-strong)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase">
              {t("login.title")}
            </DialogTitle>
            <DialogDescription>{t("login.subtitle")}</DialogDescription>
          </DialogHeader>
          <LoginForm
            key={selectedRole}
            initialTab={modalTab}
            onSuccess={() => setLoginOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
