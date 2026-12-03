import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  Mic,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  LanguageSwitcher,
  LiquidGlassLogoReveal,
  LiquidGlassTabBar,
  PulseBeacon,
  SpotlightCard,
  TelemetryRing,
  ThemeToggle,
  type LiquidGlassTabItem,
  type TelemetryTone,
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

const PROTOCOL_CHIPS = [
  { code: "01", name: "Malaria · RDT + ACT" },
  { code: "02", name: "Dengue · NS1 + Platelets" },
  { code: "03", name: "TB · NTEP / DOTS" },
  { code: "04", name: "ANC · Maternal 108" },
  { code: "05", name: "Diabetes · Glycemic" },
  { code: "06", name: "Hypertension · BP Flags" },
  { code: "07", name: "Anaemia · Hb + IFA" },
  { code: "08", name: "Pneumonia · SpO2 / IMNCI" },
];

interface ShowcaseStage {
  num: string;
  titleKey: string;
  descKey: string;
  metricKey: string;
  score: number;
  tone: TelemetryTone;
  icon: typeof Mic;
}

const SHOWCASE_STAGES: ShowcaseStage[] = [
  {
    num: "01",
    titleKey: "hero.step01Title",
    descKey: "hero.step01Desc",
    metricKey: "hero.step01Metric",
    score: 96,
    tone: "cyan",
    icon: Mic,
  },
  {
    num: "02",
    titleKey: "hero.step02Title",
    descKey: "hero.step02Desc",
    metricKey: "hero.step02Metric",
    score: 99,
    tone: "teal",
    icon: ShieldCheck,
  },
  {
    num: "03",
    titleKey: "hero.step03Title",
    descKey: "hero.step03Desc",
    metricKey: "hero.step03Metric",
    score: 100,
    tone: "amber",
    icon: Stethoscope,
  },
  {
    num: "04",
    titleKey: "hero.step04Title",
    descKey: "hero.step04Desc",
    metricKey: "hero.step04Metric",
    score: 94,
    tone: "emerald",
    icon: HeartHandshake,
  },
];

export function LandingPage() {
  const t = useT("auth");
  const tc = useT("common");
  const { theme } = useTheme();
  const rootRef = useRef<HTMLDivElement>(null);

  const [introDone, setIntroDone] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [selectedRole, setSelectedRole] = useState("citizen");
  const [loginOpen, setLoginOpen] = useState(false);
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    if (introDone) return;
    const timer = window.setTimeout(() => setIntroDone(true), 850);
    return () => window.clearTimeout(timer);
  }, [introDone]);

  useEffect(() => {
    if (!introDone || !rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".hero-stagger",
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.72,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform",
        },
      );
    }, rootRef);

    return () => ctx.revert();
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
  const currentStage = SHOWCASE_STAGES[activeStage] ?? SHOWCASE_STAGES[0];
  const StageIcon = currentStage.icon;

  return (
    <div ref={rootRef} className="relative min-h-screen overflow-x-hidden">
      <ParticleSceneCanvas ready={introDone} tone={theme} />
      <div
        aria-hidden="true"
        className="ambient-grid pointer-events-none fixed inset-0 z-0 opacity-60"
      />

      {!introDone && (
        <div
          role="status"
          aria-label={t("hero.loadingLabel")}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[var(--bg)]"
        >
          <LiquidGlassLogoReveal look={theme} className="h-48 w-48" speed={1.6} loop={false} />
          <p className="font-display text-lg font-semibold tracking-[0.22em] uppercase text-[var(--fg)]">
            {tc("appName")}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setIntroDone(true)}>
            {t("hero.skipIntro")}
          </Button>
        </div>
      )}

      <header className="morphism-glass fixed top-0 right-0 left-0 z-40 rounded-none border-x-0 border-t-0">
        <nav className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 font-display text-xl font-extrabold tracking-[0.14em] uppercase text-[var(--fg)]"
          >
            <span>{tc("appName")}</span>
            <PulseBeacon tone="cyan" />
          </Link>

          <div className="hidden lg:flex lg:w-[360px]">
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
              className="hidden px-2.5 text-sm font-semibold text-[var(--muted)] transition-colors hover:text-[var(--fg)] md:inline-block"
            >
              {t("hero.protocols")}
            </a>
            <a
              href="#loop"
              className="hidden px-2.5 text-sm font-semibold text-[var(--muted)] transition-colors hover:text-[var(--fg)] md:inline-block"
            >
              {t("hero.guild")}
            </a>
            <LanguageSwitcher compact />
            <ThemeToggle />
            <Button asChild size="sm" variant="secondary" className="hidden sm:inline-flex">
              <Link to="/login">{t("hero.signIn")}</Link>
            </Button>
          </div>
        </nav>
      </header>

      <main className="relative z-10 pt-24 sm:pt-28">
        {/* Hero Section: Kinetic Typography + Telemetry HUD */}
        <section className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6 lg:pt-12 lg:pb-24">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="hero-stagger inline-flex items-center gap-2.5 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3.5 py-1.5 backdrop-blur-md">
                <PulseBeacon tone="cyan" />
                <span className="font-mono text-xs font-bold tracking-widest uppercase text-[#0891B2] dark:text-[#22D3EE]">
                  {t("hero.liveBadge")}
                </span>
              </div>

              <h1 className="hero-stagger font-display text-5xl font-extrabold leading-[0.94] tracking-tight sm:text-7xl lg:text-[5.25rem]">
                <span className="block text-[var(--fg)]">{t("hero.headlineA")}</span>
                <span className="text-outline my-1 block">
                  {t("hero.headlineOutline")}
                </span>
                <span className="block bg-gradient-to-r from-[#22D3EE] via-[#2DD4BF] to-[#F59E0B] bg-clip-text text-transparent">
                  {t("hero.headlineB")}
                </span>
              </h1>

              <p className="hero-stagger max-w-xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
                {t("hero.subtitle")}
              </p>

              <div className="hero-stagger flex flex-wrap items-center gap-3.5 pt-2">
                <Button asChild size="lg" variant="accent" className="group">
                  <Link to="/signup">
                    <span>{t("hero.getStarted")}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="secondary">
                  <Link to="/login">{t("hero.signIn")}</Link>
                </Button>
              </div>
            </div>

            {/* Right: Tactile Obsidian Glass Telemetry HUD */}
            <div className="hero-stagger lg:col-span-5">
              <SpotlightCard
                surface="glass"
                className="rounded-[24px] p-5 sm:p-6"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#F59E0B]" />
                    <span className="font-display text-sm font-bold tracking-wide text-[var(--fg)]">
                      {t("hero.hudTitle")}
                    </span>
                  </div>
                  <PulseBeacon tone="emerald" label="LIVE" />
                </div>

                <div className="my-6 grid grid-cols-2 gap-4">
                  <div className="morphism-clay flex flex-col items-center rounded-[18px] p-4">
                    <TelemetryRing
                      value={98}
                      size={104}
                      tone="cyan"
                      label={t("hero.ringTriageLabel")}
                      sublabel={t("hero.ringTriageSub")}
                    />
                  </div>
                  <div className="morphism-clay flex flex-col items-center rounded-[18px] p-4">
                    <TelemetryRing
                      value={94}
                      size={104}
                      tone="amber"
                      label={t("hero.ringVoiceLabel")}
                      sublabel={t("hero.ringVoiceSub")}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {roleTabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleRoleTabChange(item.id)}
                      className="morphism-clay-btn flex min-h-11 flex-col items-center justify-center gap-1 rounded-[12px] px-2 py-2 text-xs font-semibold text-[var(--fg)]"
                    >
                      <span className="text-[var(--primary)]">{item.icon}</span>
                      <span className="max-w-full truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </SpotlightCard>
            </div>
          </div>

          {/* 4-Column Proof Strip */}
          <div className="hero-stagger mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { val: t("hero.proof1Value"), label: t("hero.proof1Label"), tone: "text-[#22D3EE]" },
              { val: t("hero.proof2Value"), label: t("hero.proof2Label"), tone: "text-[#2DD4BF]" },
              { val: t("hero.proof3Value"), label: t("hero.proof3Label"), tone: "text-[#F59E0B]" },
              { val: t("hero.proof4Value"), label: t("hero.proof4Label"), tone: "text-[#10B981]" },
            ].map((stat) => (
              <SpotlightCard key={stat.label} surface="clay" className="rounded-[18px] p-5">
                <p className={cn("font-display text-3xl font-extrabold tracking-tight", stat.tone)}>
                  {stat.val}
                </p>
                <p className="mt-1 text-sm font-medium text-[var(--muted)]">{stat.label}</p>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* Interactive Numbered Clinical Architecture Showcase */}
        <section id="protocols" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[var(--fg)] sm:text-4xl">
              {t("hero.showcaseHeading")}
            </h2>
            <span className="font-mono text-xs font-bold tracking-widest uppercase text-[var(--muted)]">
              {t("hero.protocols")}
            </span>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-5">
              {SHOWCASE_STAGES.map((stage, idx) => {
                const isActive = activeStage === idx;
                return (
                  <button
                    key={stage.num}
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    className={cn(
                      "spotlight-surface flex items-start gap-4 rounded-[18px] p-4 text-left transition-transform active:scale-[0.99]",
                      isActive
                        ? "morphism-molten text-[var(--fg)]"
                        : "morphism-clay text-[var(--muted)] hover:text-[var(--fg)]",
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-sm font-extrabold tracking-wider",
                        isActive ? "text-[#F59E0B]" : "text-[var(--primary)]",
                      )}
                    >
                      {stage.num}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-display text-base font-bold text-[var(--fg)]">
                        {t(stage.titleKey)}
                      </p>
                      <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted)]">
                        {t(stage.descKey)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7">
              <SpotlightCard
                surface="glass"
                className="flex h-full flex-col justify-between rounded-[24px] p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-start justify-between gap-6">
                  <div className="max-w-md space-y-3">
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--primary)]/35 bg-[var(--primary)]/14 text-[var(--primary)]">
                      <StageIcon className="h-6 w-6" />
                    </div>
                    <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#F59E0B]">
                      {currentStage.num}
                    </p>
                    <h3 className="font-display text-2xl font-extrabold text-[var(--fg)] sm:text-3xl">
                      {t(currentStage.titleKey)}
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                      {t(currentStage.descKey)}
                    </p>
                  </div>

                  <div className="morphism-clay rounded-[20px] p-4">
                    <TelemetryRing
                      value={currentStage.score}
                      size={126}
                      strokeWidth={10}
                      tone={currentStage.tone}
                      label={t(currentStage.metricKey)}
                    />
                  </div>
                </div>

                <div className="mt-8 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-5 sm:grid-cols-4">
                  {PROTOCOL_CHIPS.map((chip) => (
                    <div
                      key={chip.code}
                      className="morphism-clay rounded-[12px] px-3 py-2 text-xs font-semibold text-[var(--fg)]"
                    >
                      <span className="mr-1.5 font-mono text-[10px] text-[var(--primary)]">
                        {chip.code}
                      </span>
                      <span>{chip.name}</span>
                    </div>
                  ))}
                </div>
              </SpotlightCard>
            </div>
          </div>
        </section>

        {/* Legacy Paper vs Sahayak AI Contrast Matrix */}
        <section id="loop" className="mx-auto max-w-7xl px-4 pt-6 pb-20 sm:px-6 lg:pb-28">
          <div className="mb-10 max-w-2xl space-y-3">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[var(--fg)] sm:text-4xl">
              {t("hero.guildHeadingA")} {t("hero.guildHeadingOutline")} {t("hero.guildHeadingB")}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--muted)] sm:text-base">
              {t("hero.guildDesc")}
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <SpotlightCard surface="glass" className="rounded-[22px] p-6 opacity-85">
              <div className="mb-5 flex items-center gap-2.5 border-b border-white/10 pb-3.5">
                <AlertTriangle className="h-5 w-5 text-[#F43F5E]" />
                <h3 className="font-display text-lg font-bold text-[var(--fg)]">
                  {t("hero.compareLegacyTitle")}
                </h3>
              </div>
              <ul className="space-y-3.5 text-sm text-[var(--muted)]">
                <li>{t("hero.compareLegacy1")}</li>
                <li>{t("hero.compareLegacy2")}</li>
                <li>{t("hero.compareLegacy3")}</li>
              </ul>
            </SpotlightCard>

            <SpotlightCard surface="molten" className="rounded-[22px] p-6">
              <div className="mb-5 flex items-center gap-2.5 border-b border-[#F59E0B]/25 pb-3.5">
                <CheckCircle2 className="h-5 w-5 text-[#10B981]" />
                <h3 className="font-display text-lg font-bold text-[var(--fg)]">
                  {t("hero.compareSahayakTitle")}
                </h3>
              </div>
              <ul className="space-y-3.5 text-sm font-medium text-[var(--fg)]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22D3EE]" />
                  <span>{t("hero.compareSahayak1")}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22D3EE]" />
                  <span>{t("hero.compareSahayak2")}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                  <span>{t("hero.compareSahayak3")}</span>
                </li>
              </ul>
              <div className="mt-6 flex flex-wrap gap-3 pt-2">
                <Button asChild size="default" variant="accent">
                  <Link to="/signup">{t("hero.getStarted")}</Link>
                </Button>
                <Button asChild size="default" variant="secondary">
                  <Link to="/login">{t("hero.signIn")}</Link>
                </Button>
              </div>
            </SpotlightCard>
          </div>
        </section>
      </main>

      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{t("login.title")}</DialogTitle>
            <DialogDescription>{t("login.subtitle")}</DialogDescription>
          </DialogHeader>
          <LoginForm initialTab={modalTab} onSuccess={() => setLoginOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
