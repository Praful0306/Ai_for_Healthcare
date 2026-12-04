import { useEffect } from "react"
import { useLocation } from "react-router-dom"
import { Moon, Sun } from "lucide-react"
import { setRouteDefault, toggleTheme, useTheme } from "@/lib/themeMode"

/** Keeps the "no choice yet" theme in step with the page: landing light, app dark. */
export function ThemeRouteSync() {
  const { pathname } = useLocation()
  useEffect(() => {
    setRouteDefault(pathname === "/" ? "light" : "dark")
  }, [pathname])
  return null
}

/** Sun / moon switch. `floating` pins it to the bottom-right corner (pages without a top bar). */
export function ThemeToggle({ floating = false }: { floating?: boolean }) {
  const theme = useTheme()
  const dark = theme === "dark"
  const label = dark ? "Switch to light theme" : "Switch to dark theme"

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={[
        "theme-toggle group inline-flex h-9 w-[64px] shrink-0 items-center rounded-full border p-1 transition-colors duration-300",
        dark
          ? "border-white/10 bg-white/[0.06] hover:bg-white/[0.1]"
          : "border-slate-200 bg-white hover:bg-slate-50 shadow-sm",
        floating ? "fixed bottom-5 right-5 z-[60] shadow-lg" : "relative",
      ].join(" ")}
    >
      <span
        className={[
          "absolute top-1 flex h-7 w-7 items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
          dark ? "left-[31px] bg-indigo-500 text-white" : "left-1 bg-amber-400 text-white",
        ].join(" ")}
      >
        {dark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
      </span>
      <Sun className={`ml-1.5 h-3.5 w-3.5 transition-opacity ${dark ? "opacity-40 text-gray-400" : "opacity-0"}`} />
      <Moon className={`ml-auto mr-1.5 h-3.5 w-3.5 transition-opacity ${dark ? "opacity-0" : "opacity-50 text-slate-400"}`} />
    </button>
  )
}
