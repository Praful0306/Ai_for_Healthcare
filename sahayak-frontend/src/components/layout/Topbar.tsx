import { motion, AnimatePresence } from "framer-motion"
import { Wifi, WifiOff, Bell, Menu, ChevronRight, CloudUpload, BookOpenCheck } from "lucide-react"
import { useLocation } from "react-router-dom"
import { useOffline } from "@/hooks/useOffline"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const PAGE_TITLES: Record<string, string> = {
  "/patient": "Dashboard",
  "/patient/diagnose": "Symptom check",
  "/patient/upload": "Upload report",
  "/patient/reports": "Medical reports",
  "/patient/vitals": "Vitals",
  "/patient/access": "Share with doctor",
  "/patient/call": "Call centre",
  "/patient/watch": "Watch sync",
  "/patient/chat": "Health chat",
  "/patient/profile": "Profile",
  "/doctor": "Dashboard",
  "/doctor/access": "Open a patient",
  "/doctor/appointments": "Appointments",
  "/doctor/chat": "Medical chat",
  "/asha": "Dashboard",
  "/asha/patients": "My patients",
  "/asha/diagnose": "Voice diagnosis",
  "/asha/heatmap": "Disease map",
  "/asha/tasks": "Tasks",
  "/asha/reminders": "Reminders",
  "/asha/maternal": "Maternal care",
  "/asha/immunization": "Immunisation",
  "/asha/surveillance": "Surveillance",
  "/asha/report": "Government report",
  "/asha/chat": "Health chat",
}

const SECTION: Record<string, string> = { patient: "Patient", doctor: "Doctor", asha: "ASHA" }

function today() {
  return new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })
}

interface TopbarProps {
  onMobileMenu?: () => void
}

export function Topbar({ onMobileMenu }: TopbarProps) {
  const { isOnline, queueCount } = useOffline()
  const location = useLocation()
  const title =
    PAGE_TITLES[location.pathname] ??
    (location.pathname.startsWith("/doctor/patient/") ? "Patient record" : "Sahayak")
  const parts = location.pathname.split("/").filter(Boolean)
  const section = SECTION[parts[0] ?? ""] ?? ""
  const isSubPage = parts.length > 1

  return (
    <header className="sticky top-0 z-30 flex h-[68px] shrink-0 items-center gap-3 border-b border-line bg-canvas/80 px-4 backdrop-blur-xl sm:px-6">
      <button
        onClick={onMobileMenu}
        className="rounded-xl p-2 text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-3">
          <span>{section}</span>
          {isSubPage && (
            <>
              <ChevronRight className="h-3 w-3 text-ink-4" />
              <span className="truncate">{title}</span>
            </>
          )}
          {!isSubPage && <span className="hidden sm:inline">· {today()}</span>}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={title}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="truncate font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink"
          >
            {title}
          </motion.h1>
        </AnimatePresence>
      </div>


      {/* connection status: honest, because offline is the product */}
      <div
        className={cn(
          "flex h-9 items-center gap-2 rounded-full border px-3 text-[12px] font-semibold",
          isOnline ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800",
        )}
        role="status"
      >
        <span className="relative flex h-2 w-2">
          <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", isOnline ? "bg-emerald-500" : "bg-amber-500")} />
          <span className={cn("relative inline-flex h-2 w-2 rounded-full", isOnline ? "bg-emerald-500" : "bg-amber-500")} />
        </span>
        {isOnline ? <Wifi className="h-3.5 w-3.5 sm:hidden" /> : <WifiOff className="h-3.5 w-3.5 sm:hidden" />}
        <span className="hidden sm:inline">{isOnline ? "Online" : "Offline · saving on device"}</span>
      </div>

      {queueCount > 0 && (
        <div className="hidden h-9 items-center gap-1.5 rounded-full border border-role-200 bg-role-50 px-3 text-[12px] font-semibold text-role-700 md:flex">
          <CloudUpload className="h-3.5 w-3.5" />
          {queueCount} to sync
        </div>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-2 shadow-soft transition-colors hover:text-ink"
            aria-label="Notifications"
          >
            <Bell className="h-[18px] w-[18px]" />
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-saffron-500 ring-2 ring-white" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80 overflow-hidden rounded-2xl border-line p-0 shadow-float">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[13px] font-semibold text-ink">Notifications</span>
            <span className="rounded-full bg-saffron-50 px-2 py-0.5 text-[10.5px] font-bold text-saffron-700">1 new</span>
          </div>
          <DropdownMenuItem className="m-2 cursor-pointer rounded-xl p-3 focus:bg-surface-2">
            <div className="flex w-full items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-role-50 text-role-600">
                <BookOpenCheck className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-ink">Clinical guidelines ready</p>
                <p className="mt-0.5 text-[12px] text-ink-3">12 ICMR protocols are loaded on this device</p>
              </div>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
