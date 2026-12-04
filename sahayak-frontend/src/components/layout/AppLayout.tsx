import { useState } from "react"
import { Outlet } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import { Sidebar } from "./Sidebar"
import { Topbar } from "./Topbar"
import { OfflineBar } from "@/components/shared/OfflineBar"
import { GradientWave } from "@/components/ui/gradient-wave"
import { useTheme } from "@/lib/themeMode"
import "@/styles/dashboard-glass.css"

// Sky-blue wave theme behind every dashboard page. A soft veil on top keeps
// cards and text readable; the dark theme uses a deep navy version of the wave.
const WAVE_LIGHT = ["#7dd3fc", "#e0f2fe", "#38bdf8", "#f0f9ff", "#0ea5e9", "#bae6fd"]
const WAVE_DARK  = ["#0c1a33", "#0ea5e9", "#0b1222", "#1e40af", "#0c1a33", "#0284c7"]

function DashboardBackdrop() {
  const theme = useTheme()
  const dark = theme === "dark"
  return (
    <div className="absolute inset-0 z-0 pointer-events-none" aria-hidden="true">
      <GradientWave colors={dark ? WAVE_DARK : WAVE_LIGHT} />
      <div
        className="absolute inset-0"
        style={{ background: dark ? "rgba(8,8,16,0.38)" : "rgba(255,255,255,0.18)" }}
      />
    </div>
  )
}

interface AppLayoutProps {
  role: string
}

export default function AppLayout({ role }: AppLayoutProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="dash-shell relative flex h-screen bg-[#080810] overflow-hidden">
      <DashboardBackdrop />
      {/* Desktop sidebar */}
      <div className="hidden lg:block relative z-10">
        <Sidebar
          role={role}
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
        />
      </div>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              key="overlay"
              className="fixed inset-0 bg-black/60 z-40 lg:hidden"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              key="mobile-sidebar"
              className="fixed inset-y-0 left-0 z-50 lg:hidden"
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <Sidebar
                role={role}
                collapsed={false}
                onToggle={() => setMobileOpen(false)}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main content */}
      <div className="relative z-10 flex flex-col flex-1 min-w-0 overflow-hidden">
        <OfflineBar />
        <Topbar onMobileMenu={() => setMobileOpen(true)} />

        <main className="flex-1 overflow-y-auto">
          <motion.div
            key={role}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  )
}
