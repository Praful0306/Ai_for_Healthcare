import { useRef, type ReactNode } from "react"
import { motion, type Variants } from "framer-motion"
import { ArrowUpRight, type LucideIcon } from "lucide-react"
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/motion"
import { cn } from "@/lib/utils"

/* Shared dashboard building blocks. Colour rule (60/30/10):
   white cards on porcelain, the role colour for the one thing that matters most,
   red/amber only when something is actually at risk. */

export const rise: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const } },
}
export const riseGroup: Variants = { hidden: {}, visible: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } }

/** Counts up once, on mount, with an expo ease. */
export function CountUp({ to, suffix = "", className }: { to: number; suffix?: string; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  useGSAP(
    () => {
      if (!el.current) return
      if (prefersReducedMotion()) {
        el.current.textContent = `${Math.round(to)}${suffix}`
        return
      }
      const o = { n: 0 }
      gsap.to(o, {
        n: to,
        duration: 1.4,
        ease: "expo.out",
        onUpdate: () => {
          if (el.current) el.current.textContent = `${Math.round(o.n)}${suffix}`
        },
      })
    },
    { dependencies: [to] },
  )
  return (
    <span ref={el} className={cn("tabular-nums", className)}>
      0{suffix}
    </span>
  )
}

/** Greeting band at the top of each role's home. */
export function PageHero({
  eyebrow,
  title,
  highlight,
  sub,
  actions,
  children,
}: {
  eyebrow: ReactNode
  title: ReactNode
  highlight?: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <motion.section
      variants={rise}
      className="relative overflow-hidden rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-8"
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-role-100/80 blur-3xl" />
        <div className="absolute -bottom-40 right-1/3 h-64 w-64 rounded-full bg-saffron-50 blur-3xl" />
        <svg viewBox="0 0 400 80" className="absolute bottom-4 right-0 h-16 w-[48%] text-role-200" preserveAspectRatio="none">
          <path d="M0 44 H150 l10 -12 l9 12 h14 l9 -34 l12 66 l10 -50 l9 18 h26 l8 -8 l8 8 H400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="relative flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full bg-role-50 px-3 py-1 text-[12px] font-semibold text-role-700 ring-1 ring-inset ring-role-200">
            {eyebrow}
          </div>
          <h1 className="mt-4 font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[40px]">
            {title}
            {highlight && <span className="text-role-600"> {highlight}</span>}
          </h1>
          {sub && <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-ink-3">{sub}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="relative mt-6">{children}</div>}
    </motion.section>
  )
}

type Tone = "role" | "risk" | "warn" | "ok" | "neutral" | "cobalt" | "saffron" | "care"
const TONE: Record<Tone, { chip: string; value: string; bar: string }> = {
  role: { chip: "bg-role-50 text-role-600", value: "text-ink", bar: "bg-role-500" },
  risk: { chip: "bg-red-50 text-red-600", value: "text-red-700", bar: "bg-red-500" },
  warn: { chip: "bg-amber-50 text-amber-700", value: "text-ink", bar: "bg-amber-500" },
  ok: { chip: "bg-emerald-50 text-emerald-700", value: "text-ink", bar: "bg-emerald-500" },
  neutral: { chip: "bg-surface-2 text-ink-2", value: "text-ink", bar: "bg-ink-3" },
  cobalt: { chip: "bg-cobalt-50 text-cobalt-600", value: "text-ink", bar: "bg-cobalt-500" },
  saffron: { chip: "bg-saffron-50 text-saffron-600", value: "text-ink", bar: "bg-saffron-500" },
  care: { chip: "bg-care-50 text-care-600", value: "text-ink", bar: "bg-care-500" },
}

export function StatCard({
  label,
  value,
  suffix,
  icon: Icon,
  tone = "neutral",
  hint,
  onClick,
}: {
  label: string
  value: number | string
  suffix?: string
  icon: LucideIcon
  tone?: Tone
  hint?: ReactNode
  onClick?: () => void
}) {
  const t = TONE[tone]
  const Comp = onClick ? motion.button : motion.div
  return (
    <Comp
      variants={rise}
      onClick={onClick}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[22px] border border-line bg-white p-5 text-left shadow-soft transition-[transform,box-shadow] duration-300",
        onClick && "hover:-translate-y-0.5 hover:shadow-lift",
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", t.chip)}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        {onClick && <ArrowUpRight className="h-4 w-4 text-ink-4 transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" />}
      </div>
      <p className={cn("mt-5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em]", t.value)}>
        {typeof value === "number" ? <CountUp to={value} suffix={suffix} /> : value}
      </p>
      <p className="mt-2 text-[13px] font-medium text-ink-3">{label}</p>
      {hint && <div className="mt-3 text-[12px] text-ink-3">{hint}</div>}
      <span className={cn("absolute inset-x-5 bottom-0 h-[3px] origin-left scale-x-0 rounded-t-full transition-transform duration-500 group-hover:scale-x-100", t.bar)} />
    </Comp>
  )
}

/** Quick action. The first one in a row is `primary` (role fill); the rest stay quiet. */
export function ActionTile({
  label,
  sub,
  icon: Icon,
  onClick,
  primary,
}: {
  label: string
  sub?: string
  icon: LucideIcon
  onClick: () => void
  primary?: boolean
}) {
  return (
    <motion.button
      variants={rise}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={cn(
        "group relative flex min-h-[104px] flex-col justify-between overflow-hidden rounded-[22px] p-5 text-left transition-[transform,box-shadow,background-color] duration-300 hover:-translate-y-0.5",
        primary
          ? "bg-role-600 text-white shadow-[0_18px_36px_-18px_rgb(var(--role-600)/0.9)] hover:bg-role-700"
          : "border border-line bg-white text-ink shadow-soft hover:shadow-lift",
      )}
    >
      {primary && <span className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10 blur-xl" aria-hidden="true" />}
      <div className="flex items-start justify-between">
        <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", primary ? "bg-white/15" : "bg-role-50 text-role-600")}>
          <Icon className="h-5 w-5" />
        </span>
        <ArrowUpRight className={cn("h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5", primary ? "text-white/70" : "text-ink-4")} />
      </div>
      <div className="mt-4">
        <p className="text-[15px] font-semibold leading-tight">{label}</p>
        {sub && <p className={cn("mt-1 text-[12.5px]", primary ? "text-white/75" : "text-ink-3")}>{sub}</p>}
      </div>
    </motion.button>
  )
}

/** White panel with an optional title row. */
export function Panel({
  title,
  sub,
  icon: Icon,
  action,
  className,
  bodyClassName,
  children,
  tone = "role",
}: {
  title?: ReactNode
  sub?: ReactNode
  icon?: LucideIcon
  action?: ReactNode
  className?: string
  bodyClassName?: string
  children: ReactNode
  tone?: Tone
}) {
  return (
    <motion.section variants={rise} className={cn("overflow-hidden rounded-[24px] border border-line bg-white shadow-soft", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", TONE[tone].chip)}>
                <Icon className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold text-ink">{title}</h2>
              {sub && <p className="truncate text-[12.5px] text-ink-3">{sub}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      <div className={cn("p-6", bodyClassName)}>{children}</div>
    </motion.section>
  )
}
