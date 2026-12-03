import { useEffect } from "react"

export type Role = "patient" | "doctor" | "asha"

export const ROLE_META: Record<Role, { label: string; hindi: string; tagline: string }> = {
  patient: { label: "Patient", hindi: "मरीज़", tagline: "Your health, in your language" },
  doctor: { label: "Doctor", hindi: "डॉक्टर", tagline: "Every case, with its full story" },
  asha: { label: "ASHA Worker", hindi: "आशा कार्यकर्ता", tagline: "The village's first responder" },
}

/** Tints the whole app (brand-* / role-* utilities, focus rings) to a role. */
export function applyRole(role: string | undefined | null) {
  const r = role === "doctor" || role === "asha" ? role : "patient"
  document.documentElement.dataset.role = r
}

export function useRoleTheme(role: string | undefined | null) {
  useEffect(() => {
    applyRole(role)
  }, [role])
}

/** Hex values for places that need raw colours (canvas, charts, SVG). */
export const PALETTE = {
  ink: "#0B1F24",
  ink2: "#3C5157",
  ink3: "#607479",
  line: "#E1E7E5",
  canvas: "#F5F7F6",
  care: { 50: "#EEFBF8", 100: "#D3F4EC", 300: "#6FD4C2", 400: "#36B9A6", 500: "#14998A", 600: "#0B7C71", 700: "#0B645C" },
  saffron: { 50: "#FFF4EE", 100: "#FFE4D4", 300: "#FF9F72", 400: "#FB7A45", 500: "#F05A26", 600: "#D9431A" },
  cobalt: { 50: "#EFF3FE", 100: "#DCE5FD", 300: "#93AEF7", 400: "#6487F0", 500: "#4166E3", 600: "#2F4ECB" },
  risk: { EMERGENCY: "#DC2626", HIGH: "#EA580C", MEDIUM: "#D97706", LOW: "#16A34A" },
} as const

export const ROLE_HEX: Record<Role, { 500: string; 600: string; 100: string; 50: string }> = {
  patient: { 500: PALETTE.care[500], 600: PALETTE.care[600], 100: PALETTE.care[100], 50: PALETTE.care[50] },
  doctor: { 500: PALETTE.cobalt[500], 600: PALETTE.cobalt[600], 100: PALETTE.cobalt[100], 50: PALETTE.cobalt[50] },
  asha: { 500: PALETTE.saffron[500], 600: PALETTE.saffron[600], 100: PALETTE.saffron[100], 50: PALETTE.saffron[50] },
}

/**
 * Categorical chart colours. Ordered so neighbours stay far apart on the
 * colour wheel: teal 174°, saffron 16°, cobalt 225°, ochre 40°, plum 300°, sage 140°.
 * All hold ≥ 3:1 against white so slices and bars read without a legend.
 */
export const CHART_COLORS = ["#0B7C71", "#F05A26", "#2F4ECB", "#C98A12", "#9A3D8F", "#4F8A5B", "#607479"] as const

/** One tooltip look for every recharts chart. */
export const CHART_TOOLTIP = {
  contentStyle: {
    background: "#FFFFFF",
    border: "1px solid #E1E7E5",
    borderRadius: 12,
    boxShadow: "0 12px 32px -12px rgba(11,31,36,0.25)",
    fontSize: 12,
    fontFamily: "Figtree, sans-serif",
    color: "#0B1F24",
    padding: "8px 12px",
  },
  labelStyle: { color: "#607479", fontWeight: 600, marginBottom: 2 },
  itemStyle: { color: "#0B1F24" },
  cursor: { fill: "rgba(11,31,36,0.04)" },
} as const

export const CHART_AXIS = { stroke: "#94A3A6", fontSize: 11, tickLine: false, axisLine: false } as const
export const CHART_GRID = { stroke: "#E1E7E5", strokeDasharray: "3 4", vertical: false } as const
