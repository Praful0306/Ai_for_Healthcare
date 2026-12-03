import React, { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { LogOut, Menu, type LucideIcon } from "lucide-react";
import type { Role } from "@contracts";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  LanguageSwitcher,
  NotificationBell,
  ShaderBackground,
  StatusGlyph,
  ThemeToggle,
} from "@/components/common";
import { useTheme } from "@/app/theme";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  roles: Role[];
}

interface NavModule {
  nav?: NavItem[];
}

interface AssistantFabModule {
  default?: React.ComponentType;
}

const navModules = import.meta.glob<NavModule>("/src/features/*/nav.ts", { eager: true });
const fabModules = import.meta.glob<AssistantFabModule>(
  "/src/features/assistant/AssistantFab.tsx",
  { eager: true },
);

const ALL_NAV: NavItem[] = Object.values(navModules).flatMap((m) => m.nav ?? []);
const AssistantFab = Object.values(fabModules)[0]?.default;

const PILL_SPRING = { type: "spring" as const, stiffness: 380, damping: 32 };

function useRoleNav(role: Role): NavItem[] {
  return ALL_NAV.filter((item) => item.roles.includes(role));
}

function BrandMark() {
  const t = useT("common");
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-[0.14em] uppercase text-[var(--fg)] transition-opacity hover:opacity-85"
    >
      <span>{t("appName")}</span>
      <StatusGlyph tone="teal" />
    </Link>
  );
}

function AnimatedOutlet() {
  const location = useLocation();
  const reduce = useReducedMotion();

  return (
    <motion.div
      key={location.pathname}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <Outlet />
    </motion.div>
  );
}

function MobileBottomLayout({
  role,
  baseFontClass,
  showAssistantFab = false,
}: {
  role: Role;
  baseFontClass?: string;
  showAssistantFab?: boolean;
}) {
  const { me, logout } = useAuth();
  const { theme } = useTheme();
  const t = useT("common");
  const navigate = useNavigate();
  const items = useRoleNav(role);
  const reduce = useReducedMotion();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className={cn("relative min-h-screen overflow-x-clip pb-24", baseFontClass)}>
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <header className="glass-panel sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark />
            {me && (
              <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 text-xs font-semibold text-[var(--sand)] sm:inline-flex">
                <span>{me.full_name}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher compact syncProfile />
            <NotificationBell />
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("logout")}
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {items.length > 0 && (
          <nav
            aria-label={role}
            className="mx-auto hidden max-w-6xl items-center gap-1.5 overflow-x-auto px-4 pb-2.5 md:flex"
          >
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/c" || item.to === "/a"}
                  className={({ isActive }) =>
                    cn(
                      "relative inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors",
                      isActive
                        ? "text-[var(--primary-fg)]"
                        : "text-[var(--muted)] hover:bg-[var(--primary)]/10 hover:text-[var(--fg)]",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId={`top-pill-${role}`}
                          transition={reduce ? { duration: 0.01 } : PILL_SPRING}
                          className="absolute inset-0 rounded-full bg-[var(--primary)] shadow-[0_6px_20px_-4px_rgba(45,212,191,0.48),inset_0_1px_0_rgba(255,255,255,0.35)]"
                        />
                      )}
                      <Icon className="relative z-10 h-4 w-4 shrink-0" />
                      <span className="relative z-10">{t(item.labelKey)}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <AnimatedOutlet />
      </main>

      {showAssistantFab && AssistantFab && <AssistantFab />}

      {items.length > 0 && (
        <nav
          aria-label={role}
          className="glass-panel fixed inset-x-0 bottom-0 z-30 border-x-0 border-b-0 px-2 py-1.5 md:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr gap-1">
            {items.slice(0, 5).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/c" || item.to === "/a"}
                  className={({ isActive }) =>
                    cn(
                      "relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-[12px] px-1 text-[11px] font-semibold transition-colors",
                      isActive ? "text-[var(--primary)]" : "text-[var(--muted)]",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId={`mobile-pill-${role}`}
                          transition={reduce ? { duration: 0.01 } : PILL_SPRING}
                          className="absolute inset-0 rounded-[12px] border border-[var(--primary)]/35 bg-[var(--primary)]/14"
                        />
                      )}
                      <Icon className="relative z-10 h-5 w-5" />
                      <span className="relative z-10 max-w-full truncate">{t(item.labelKey)}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

function SidebarCommandLayout({ role }: { role: Role }) {
  const { me, logout } = useAuth();
  const { theme } = useTheme();
  const t = useT("common");
  const navigate = useNavigate();
  const items = useRoleNav(role);
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const navContent = (
    <div className="flex h-full flex-col gap-5 p-4">
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
        <BrandMark />
        <span className="rounded-full border border-[var(--primary)]/35 bg-[var(--primary)]/14 px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase text-[var(--primary)]">
          {t(`roles.${role}`)}
        </span>
      </div>

      <nav aria-label={role} className="flex flex-1 flex-col gap-1.5 overflow-y-auto">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/d" || item.to === "/admin"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "relative flex min-h-11 items-center gap-3 rounded-[12px] px-3.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "text-[var(--fg)]"
                    : "text-[var(--muted)] hover:bg-[var(--primary)]/8 hover:text-[var(--fg)]",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId={`sidebar-pill-${role}`}
                      transition={reduce ? { duration: 0.01 } : PILL_SPRING}
                      className="glass-card absolute inset-0 rounded-[12px] border-[var(--primary)]/45 bg-[var(--primary)]/16"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <span className="relative z-10">{t(item.labelKey)}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        {me && (
          <div className="glass-card rounded-[12px] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-bold text-[var(--fg)]">{me.full_name}</p>
              <StatusGlyph tone="success" />
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-[var(--muted)]">
              {me.public_code ?? me.email ?? me.role}
            </p>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <LanguageSwitcher compact syncProfile />
          <NotificationBell />
          <ThemeToggle />
        </div>
        <Button
          type="button"
          variant="outline"
          className="glass-interactive w-full justify-start border-[var(--border)]"
          onClick={() => void handleLogout()}
        >
          <LogOut className="h-4 w-4" />
          <span>{t("logout")}</span>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen lg:grid lg:grid-cols-[268px_1fr]">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <aside className="glass-panel hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:border-y-0 lg:border-l-0">
        {navContent}
      </aside>

      <header className="glass-panel sticky top-0 z-30 flex items-center justify-between border-x-0 border-t-0 px-4 py-2.5 lg:hidden">
        <div className="flex items-center gap-2">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="icon" aria-label="Menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>{t("appName")}</SheetTitle>
              </SheetHeader>
              {navContent}
            </SheetContent>
          </Sheet>
          <BrandMark />
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] min-w-0 px-4 py-6 sm:px-7">
        <AnimatedOutlet />
      </main>
    </div>
  );
}

export function CitizenLayout() {
  return <MobileBottomLayout role="citizen" showAssistantFab />;
}

export function AshaLayout() {
  return <MobileBottomLayout role="asha" baseFontClass="text-[17px]" showAssistantFab />;
}

export function DoctorLayout() {
  return <SidebarCommandLayout role="doctor" />;
}

export function AdminLayout() {
  return <SidebarCommandLayout role="admin" />;
}
