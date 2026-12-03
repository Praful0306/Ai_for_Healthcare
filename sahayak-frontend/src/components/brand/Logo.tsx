import { cn } from "@/lib/utils"

/** Sahayak mark: a pulse line that ends in a warm dot (the patient, reached). */
export function LogoMark({ className, tone = "role" }: { className?: string; tone?: "role" | "care" | "white" }) {
  const fill =
    tone === "white" ? "bg-white text-role-600" : tone === "care" ? "bg-care-600 text-white" : "bg-role-600 text-white"
  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center rounded-[30%] shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]",
        fill,
        className ?? "h-9 w-9",
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-[70%] w-[70%]" fill="none">
        <path
          d="M6 34h12l5-10 8 21 7-28 5 17h15"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="49" cy="34" r="4" fill="#FF9F72" />
      </svg>
    </span>
  )
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-[19px] font-semibold leading-none tracking-[-0.02em] text-ink">
          Sahayak<span className="text-role-600">.</span>
          <span className="ml-1 text-[11px] font-sans font-semibold uppercase tracking-[0.18em] text-ink-3 align-middle">AI</span>
        </span>
      )}
    </span>
  )
}
