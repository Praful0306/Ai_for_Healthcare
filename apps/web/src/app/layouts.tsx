import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { Home, LogOut, Menu, type LucideIcon } from "lucide-react";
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

const PILL_SPRING = { type: "spring" as const, stiffness: 380, damping: 34 };

function useRoleNav(role: Role): NavItem[] {
  return ALL_NAV.filter((item) => item.roles.includes(role));
}

function BrandMark() {
  const t = useT("common");
  return (
    <Link
      to="/"
      className="inline-flex shrink-0 items-center gap-2 font-display text-sm font-extrabold tracking-[0.08em] whitespace-nowrap uppercase text-[var(--fg)] transition-opacity hover:opacity-85 sm:text-lg sm:tracking-[0.12em]"
    >
      <span>{t("appName")}</span>
      <StatusGlyph tone="teal" className="hidden sm:inline-flex" />
    </Link>
  );
}

function UnifiedPortalShell({
  role,
  baseFontClass,
  mobileDock = false,
  showAssistantFab = false,
}: {
  role: Role;
  baseFontClass?: string;
  mobileDock?: boolean;
  showAssistantFab?: boolean;
}) {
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
        <span className="rounded-full border border-[var(--primary)]/35 bg-[var(--primary)]/12 px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase text-[var(--primary)]">
          {t(`roles.${role}`)}
        </span>
      </div>

      <nav aria-label={role} className="flex flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isRoot =
            item.to === "/c" || item.to === "/a" || item.to === "/d" || item.to === "/admin";
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={isRoot}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "relative flex min-h-10.5 items-center gap-3 rounded-[11px] px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "font-semibold text-[var(--fg)]"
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
                      className="morphism-clay absolute inset-0 rounded-[12px] border-[var(--primary)]/45 bg-[var(--primary)]/14"
                    />
                  )}
                  <Icon
                    className={cn(
                      "relative z-10 h-4 w-4 shrink-0 transition-colors",
                      isActive ? "text-[var(--primary)]" : "text-[var(--muted)]",
                    )}
                  />
                  <span className="relative z-10 truncate">{t(item.labelKey)}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
        {me && (
          <div className="morphism-clay rounded-[14px] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-bold text-[var(--fg)]">{me.full_name}</p>
              <StatusGlyph tone="success" />
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-[var(--muted)]">
              {me.public_code ?? me.email ?? me.role}
            </p>
          </div>
        )}
        <div className="flex items-center justify-between gap-1.5">
          <LanguageSwitcher compact syncProfile />
          <NotificationBell />
          <ThemeToggle />
        </div>
        <Link
          to="/"
          onClick={() => setOpen(false)}
          className="morphism-clay-btn inline-flex h-10 w-full items-center justify-start gap-2.5 px-3.5 text-sm font-semibold text-[var(--fg)]"
        >
          <Home className="h-4 w-4 shrink-0 text-[var(--primary)]" />
          <span className="truncate">{t("backToHome")}</span>
        </Link>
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
    <div
      className={cn(
        "relative min-h-screen overflow-x-clip lg:grid lg:grid-cols-[260px_1fr]",
        mobileDock && "pb-24 lg:pb-0",
        baseFontClass,
      )}
    >
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
        <div aria-hidden="true" className="ambient-grid pointer-events-none absolute inset-0" />
      </div>

      <aside className="morphism-glass hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:rounded-none lg:border-y-0 lg:border-l-0">
        {navContent}
      </aside>

      <header className="morphism-glass sticky top-0 z-30 flex items-center justify-between gap-2 rounded-none border-x-0 border-t-0 px-2.5 py-2 lg:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" aria-label="Menu">
                <Menu className="h-4 w-4" />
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
        <div className="flex shrink-0 items-center gap-1">
          <Link
            to="/"
            title={t("backToHome")}
            aria-label={t("backToHome")}
            className="morphism-clay-btn inline-flex h-8 w-8 shrink-0 items-center justify-center text-[var(--primary)]"
          >
            <Home className="h-3.5 w-3.5" />
          </Link>
          <LanguageSwitcher compact syncProfile />
          <NotificationBell />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1260px] min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>

      {showAssistantFab && AssistantFab && <AssistantFab />}

      {mobileDock && items.length > 0 && (
        <nav
          aria-label={role}
          className="glass-panel fixed inset-x-0 bottom-0 z-30 border-x-0 border-b-0 px-2 py-1.5 lg:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr gap-1">
            {items.slice(0, 5).map((item) => {
              const Icon = item.icon;
              const isRoot = item.to === "/c" || item.to === "/a";
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={isRoot}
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

export function CitizenLayout() {
  return <UnifiedPortalShell role="citizen" mobileDock showAssistantFab />;
}

export function AshaLayout() {
  return <UnifiedPortalShell role="asha" baseFontClass="text-[16.5px]" mobileDock showAssistantFab />;
}

export function DoctorLayout() {
  return <UnifiedPortalShell role="doctor" />;
}

export function AdminLayout() {
  return <UnifiedPortalShell role="admin" />;
}
