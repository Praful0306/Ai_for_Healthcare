/**
 * Light / dark theme for every page.
 *
 * The visitor's choice is saved in localStorage ("sahayak-theme"). Until they pick one,
 * each page keeps its own designed look: the landing page is light, the app is dark.
 * The active theme is written to <html data-theme="light|dark"> and `.dark` class, which
 * src/theme-light.css (app pages) and src/landing/landing.css (landing) react to.
 */
import { useSyncExternalStore } from "react"

export type ThemeMode = "light" | "dark"

const KEY = "sahayak-theme"
const listeners = new Set<() => void>()

function readPref(): ThemeMode | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === "light" || v === "dark" ? v : null
  } catch {
    return null
  }
}

let pref: ThemeMode | null = typeof window === "undefined" ? null : readPref()
let routeDefault: ThemeMode = "dark"

export function currentTheme(): ThemeMode {
  return pref ?? routeDefault
}

function apply() {
  if (typeof document === "undefined") return
  const t = currentTheme()
  const html = document.documentElement
  html.dataset.theme = t
  html.classList.toggle("dark", t === "dark")
  html.style.colorScheme = t
}

function emit() {
  apply()
  listeners.forEach((l) => l())
}

/** The look a page has when the visitor has not chosen a theme. */
export function setRouteDefault(t: ThemeMode) {
  if (routeDefault === t) return
  routeDefault = t
  emit()
}

export function setTheme(t: ThemeMode) {
  pref = t
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
  emit()
}

export function toggleTheme() {
  setTheme(currentTheme() === "dark" ? "light" : "dark")
}

export function subscribeTheme(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useTheme(): ThemeMode {
  return useSyncExternalStore(subscribeTheme, currentTheme, currentTheme)
}

// Set the attribute before React renders, so the first paint has the right colours.
if (typeof window !== "undefined") {
  routeDefault = window.location.pathname === "/" ? "light" : "dark"
  apply()
}
