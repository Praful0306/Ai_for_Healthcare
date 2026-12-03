import { useRef } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowRight, Check, HeartHandshake, User, Stethoscope } from "lucide-react"
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Eyebrow, Reveal, RevealHeading } from "./shared"

const ROLES = [
  {
    key: "asha",
    icon: HeartHandshake,
    name: "ASHA worker",
    hindi: "आशा कार्यकर्ता",
    line: "The village's first responder",
    items: ["Voice diagnosis in Hindi", "Maternal and immunisation tracking", "Disease map of her villages", "Government report in one tap"],
    accent: "saffron",
    featured: true,
  },
  {
    key: "patient",
    icon: User,
    name: "Patient",
    hindi: "मरीज़",
    line: "Your health, in your language",
    items: ["Check symptoms by speaking", "Read your lab reports", "Vitals history at a glance", "Share records with a code"],
    accent: "care",
    featured: false,
  },
  {
    key: "doctor",
    icon: Stethoscope,
    name: "Doctor",
    hindi: "डॉक्टर",
    line: "Every case, with its full story",
    items: ["Cases arrive already triaged", "Full history behind a share code", "Review ASHA referrals", "Appointments and call-backs"],
    accent: "cobalt",
    featured: false,
  },
] as const

const TONE = {
  saffron: { chip: "bg-saffron-50 text-saffron-700", icon: "bg-saffron-500 text-white", check: "text-saffron-600", btn: "bg-saffron-500 hover:bg-saffron-600 text-white", ring: "ring-saffron-200", glow: "from-saffron-100" },
  care: { chip: "bg-care-50 text-care-700", icon: "bg-care-600 text-white", check: "text-care-600", btn: "bg-ink hover:bg-ink/90 text-white", ring: "ring-care-200", glow: "from-care-100" },
  cobalt: { chip: "bg-cobalt-50 text-cobalt-700", icon: "bg-cobalt-600 text-white", check: "text-cobalt-600", btn: "bg-ink hover:bg-ink/90 text-white", ring: "ring-cobalt-200", glow: "from-cobalt-100" },
} as const

function TiltCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(() => {
    const el = ref.current
    if (!el || prefersReducedMotion() || window.matchMedia("(hover: none)").matches) return
    const rx = gsap.quickTo(el, "rotationX", { duration: 0.6, ease: "power3.out" })
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.6, ease: "power3.out" })
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ry(((e.clientX - r.left) / r.width - 0.5) * 8)
      rx(-((e.clientY - r.top) / r.height - 0.5) * 8)
    }
    const leave = () => { rx(0); ry(0) }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerleave", leave)
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave) }
  }, { scope: ref })
  return (
    <div ref={ref} className={className} style={{ transformPerspective: 900, transformStyle: "preserve-3d" } as React.CSSProperties}>
      {children}
    </div>
  )
}

export function Roles() {
  const navigate = useNavigate()
  return (
    <section id="roles" className="relative py-24 sm:py-32" aria-labelledby="roles-title">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Eyebrow tone="saffron">Who it&rsquo;s for</Eyebrow>
            <RevealHeading className="mt-5 max-w-2xl text-[36px] font-semibold leading-[1.04] sm:text-[48px]">
              <span id="roles-title">One record, three people who need it.</span>
            </RevealHeading>
          </div>
          <p className="max-w-sm text-[15px] leading-relaxed text-ink-2">
            The ASHA worker starts the visit, the patient owns the record, and the doctor sees the whole story when it reaches them.
          </p>
        </div>

        <Reveal className="mt-14 grid gap-5 lg:grid-cols-3" stagger={0.1}>
          {ROLES.map((r) => {
            const t = TONE[r.accent]
            const Icon = r.icon
            return (
              <div data-reveal key={r.key}>
                <TiltCard
                  className={cn(
                    "group relative flex h-full flex-col overflow-hidden rounded-[28px] border border-line bg-white p-7 shadow-soft transition-shadow duration-500 hover:shadow-float",
                    r.featured && "ring-2 " + t.ring,
                  )}
                >
                  <div className={cn("pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gradient-to-br to-transparent opacity-80 blur-2xl", t.glow)} />
                  <div className="relative flex items-start justify-between">
                    <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl shadow-soft", t.icon)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    {r.featured && <span className={cn("rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em]", t.chip)}>Primary focus</span>}
                  </div>
                  <h3 className="relative mt-7 font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">{r.name}</h3>
                  <p lang="hi" className="relative font-devanagari text-[14px] text-ink-3">{r.hindi}</p>
                  <p className="relative mt-3 text-[15px] text-ink-2">{r.line}</p>
                  <ul className="relative mt-6 space-y-3 border-t border-line pt-6">
                    {r.items.map((it) => (
                      <li key={it} className="flex items-start gap-3 text-[14.5px] text-ink">
                        <Check className={cn("mt-0.5 h-4 w-4 shrink-0", t.check)} strokeWidth={2.6} />
                        {it}
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => navigate(`/auth?role=${r.key}`)}
                    className={cn("group/btn relative mt-8 inline-flex h-12 items-center justify-center gap-2 rounded-2xl text-[14.5px] font-semibold transition-colors", t.btn)}
                  >
                    Continue as {r.key === "asha" ? "ASHA worker" : r.name.toLowerCase()}
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover/btn:translate-x-1" />
                  </button>
                </TiltCard>
              </div>
            )
          })}
        </Reveal>
      </div>
    </section>
  )
}
