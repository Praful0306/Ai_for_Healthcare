import type { LucideIcon } from "lucide-react"
import { NavLink, useNavigate } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import {
  LayoutDashboard, Mic, Upload, FileText, Share2,
  Users, Activity, Map, CheckSquare, Bell, Baby,
  Syringe, ClipboardList, MessageSquare, Watch,
  HeartPulse, LogOut, PanelLeftClose, PanelLeftOpen, Phone, CalendarClock,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/useStore"
import { clearSession } from "@/lib/auth"
import { LogoMark } from "@/components/brand/Logo"
import { ROLE_META, type Role } from "@/lib/theme"

type NavItem = { label: string; icon: LucideIcon; href: string }
type NavGroup = { title: string; items: NavItem[] }

const NAV: Record<Role, NavGroup[]> = {
  patient: [
    {
      title: "Overview",
      items: [
        { label: "Dashboard", icon: LayoutDashboard, href: "/patient" },
        { label: "Symptom check", icon: Mic, href: "/patient/diagnose" },
        { label: "Vitals", icon: HeartPulse, href: "/patient/vitals" },
      ],
    },
    {
      title: "Records",
      items: [
        { label: "Upload report", icon: Upload, href: "/patient/upload" },
        { label: "Reports", icon: FileText, href: "/patient/reports" },
        { label: "Share with doctor", icon: Share2, href: "/patient/access" },
      ],
    },
    {
      title: "Connect",
      items: [
        { label: "Call centre", icon: Phone, href: "/patient/call" },
        { label: "Watch sync", icon: Watch, href: "/patient/watch" },
        { label: "Health chat", icon: MessageSquare, href: "/patient/chat" },
      ],
    },
  ],
  doctor: [
    {
      title: "Clinic",
      items: [
        { label: "Dashboard", icon: LayoutDashboard, href: "/doctor" },
        { label: "Open a patient", icon: Share2, href: "/doctor/access" },
        { label: "Appointments", icon: CalendarClock, href: "/doctor/appointments" },
      ],
    },
    {
      title: "Assist",
      items: [{ label: "Medical chat", icon: MessageSquare, href: "/doctor/chat" }],
    },
  ],
  asha: [
    {
      title: "Today",
      items: [
        { label: "Dashboard", icon: LayoutDashboard, href: "/asha" },
        { label: "Voice diagnosis", icon: Mic, href: "/asha/diagnose" },
        { label: "My patients", icon: Users, href: "/asha/patients" },
        { label: "Tasks", icon: CheckSquare, href: "/asha/tasks" },
        { label: "Reminders", icon: Bell, href: "/asha/reminders" },
      ],
    },
    {
      title: "Programmes",
      items: [
        { label: "Maternal care", icon: Baby, href: "/asha/maternal" },
        { label: "Immunisation", icon: Syringe, href: "/asha/immunization" },
      ],
    },
    {
      title: "Village health",
      items: [
        { label: "Disease map", icon: Map, href: "/asha/heatmap" },
        { label: "Surveillance", icon: Activity, href: "/asha/surveillance" },
        { label: "Govt report", icon: ClipboardList, href: "/asha/report" },
        { label: "Health chat", icon: MessageSquare, href: "/asha/chat" },
      ],
    },
  ],
}

interface SidebarProps {
  role: string
  collapsed: boolean
  onToggle: () => void
  /** mobile drawer closes after navigation */
  onNavigate?: () => void
}

export function Sidebar({ role, collapsed, onToggle, onNavigate }: SidebarProps) {
  const { user, clearAuth } = useStore()
  const navigate = useNavigate()
  const r = (role in NAV ? role : "patient") as Role
  const groups = NAV[r]
  const name = (user as { full_name?: string } | null)?.full_name || user?.name || "Guest"
  // only patients have a profile screen today
  const openProfile = () => { if (r === "patient") navigate("/patient/profile") }

  function handleLogout() {
    clearSession()
    clearAuth()
    navigate("/auth", { replace: true })
  }

  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 264 }}
      transition={{ type: "spring", stiffness: 320, damping: 34 }}
      className="relative z-20 flex h-screen shrink-0 flex-col overflow-hidden border-r border-line bg-surface/90 backdrop-blur-xl"
      aria-label="Main navigation"
    >
      {/* brand */}
      <div className={cn("flex h-[68px] shrink-0 items-center gap-3 px-5", collapsed && "justify-center px-0")}>
        <LogoMark className="h-9 w-9 shrink-0" />
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              key="brand"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -6 }}
              transition={{ duration: 0.18 }}
              className="min-w-0"
            >
              <p className="font-display text-[17px] font-semibold leading-none tracking-[-0.02em] text-ink">
                Sahayak<span className="text-role-600">.</span>
              </p>
              <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-3">
                {ROLE_META[r].label} space
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* nav */}
      <nav className="scrollbar-none flex-1 overflow-y-auto px-3 pb-4 pt-2">
        {groups.map((group, gi) => (
          <div key={group.title} className={cn(gi > 0 && "mt-5")}>
            {!collapsed ? (
              <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-4">
                {group.title}
              </p>
            ) : (
              gi > 0 && <div className="mx-auto mb-3 h-px w-8 bg-line" />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.href}>
                    <NavLink
                      to={item.href}
                      end={item.href.split("/").length <= 2}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium transition-colors duration-150",
                          collapsed && "justify-center px-0",
                          isActive ? "text-role-700" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span
                              layoutId="nav-active"
                              className="absolute inset-0 rounded-xl bg-role-50 ring-1 ring-inset ring-role-200/70"
                              transition={{ type: "spring", stiffness: 420, damping: 34 }}
                            />
                          )}
                          {isActive && !collapsed && (
                            <motion.span
                              layoutId="nav-bar"
                              className="absolute -left-3 top-2 bottom-2 w-[3px] rounded-r-full bg-role-500"
                              transition={{ type: "spring", stiffness: 420, damping: 34 }}
                            />
                          )}
                          <Icon
                            className={cn(
                              "relative h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:scale-105",
                              isActive ? "text-role-600" : "text-ink-3 group-hover:text-ink-2",
                            )}
                            strokeWidth={isActive ? 2.2 : 1.9}
                          />
                          {!collapsed && <span className="relative truncate">{item.label}</span>}
                          {collapsed && (
                            <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lift transition-opacity duration-150 group-hover:opacity-100">
                              {item.label}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* footer */}
      <div className="shrink-0 border-t border-line p-3">
        <div className={cn("flex items-center gap-2.5 rounded-xl p-2", !collapsed && "bg-surface-2/70")}>
          <button
            onClick={openProfile}
            className="relative shrink-0 rounded-full"
            title="Profile"
            aria-label="Open profile"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-role-100 font-display text-[14px] font-semibold text-role-700 ring-2 ring-white">
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </button>
          {!collapsed && (
            <button onClick={openProfile} className="min-w-0 flex-1 text-left">
              <p className="truncate text-[13px] font-semibold leading-tight text-ink">{name}</p>
              <p className="mt-0.5 text-[11px] text-ink-3">{ROLE_META[r].label}</p>
            </button>
          )}
          {!collapsed && (
            <button
              onClick={handleLogout}
              className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-red-50 hover:text-red-600"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          onClick={onToggle}
          className={cn(
            "mt-2 hidden h-9 w-full items-center gap-2 rounded-lg px-3 text-[12px] font-medium text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink lg:flex",
            collapsed && "justify-center px-0",
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!collapsed && "Collapse"}
        </button>
      </div>
    </motion.aside>
  )
}
