import { useRef } from "react"
import { cn } from "@/lib/utils"
import { gsap, SplitText, useGSAP, prefersReducedMotion } from "@/lib/motion"

/** Section heading whose words rise out of a mask when scrolled into view. */
export function RevealHeading({
  as: Tag = "h2",
  className,
  children,
}: {
  as?: "h1" | "h2" | "h3"
  className?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLHeadingElement>(null)
  useGSAP(
    () => {
      if (!ref.current || prefersReducedMotion()) return
      const split = SplitText.create(ref.current, { type: "lines,words", mask: "lines", linesClass: "pb-[0.08em]" })
      gsap.from(split.words, {
        yPercent: 115,
        rotate: 3,
        duration: 1,
        ease: "expo.out",
        stagger: { each: 0.045, from: "start" },
        scrollTrigger: { trigger: ref.current, start: "top 85%", once: true },
      })
      return () => split.revert()
    },
    { scope: ref },
  )
  return (
    <Tag ref={ref} className={cn("font-display tracking-[-0.03em] text-ink", className)}>
      {children}
    </Tag>
  )
}

/** Fades + lifts children in, staggered, when the container enters view. */
export function Reveal({
  className,
  children,
  stagger = 0.07,
  y = 28,
  selector = "[data-reveal]",
}: {
  className?: string
  children: React.ReactNode
  stagger?: number
  y?: number
  selector?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (!ref.current || prefersReducedMotion()) return
      const items = ref.current.querySelectorAll(selector)
      const targets = items.length ? items : [ref.current]
      gsap.from(targets, {
        y,
        opacity: 0,
        duration: 0.9,
        ease: "expo.out",
        stagger: { each: stagger, from: "start" },
        scrollTrigger: { trigger: ref.current, start: "top 82%", once: true },
      })
    },
    { scope: ref },
  )
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}

export function Eyebrow({ children, tone = "care", className }: { children: React.ReactNode; tone?: "care" | "saffron" | "cobalt" | "white"; className?: string }) {
  const dot = { care: "bg-care-500", saffron: "bg-saffron-500", cobalt: "bg-cobalt-500", white: "bg-saffron-300" }[tone]
  const text = tone === "white" ? "text-care-100" : "text-ink-3"
  return (
    <span className={cn("inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em]", text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      {children}
    </span>
  )
}

/** Hand-drawn style ECG line used as a divider; draws itself on scroll. */
export function PulseLine({ className, color = "currentColor" }: { className?: string; color?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  useGSAP(
    () => {
      const path = ref.current?.querySelector("path")
      if (!path || prefersReducedMotion()) return
      const len = path.getTotalLength()
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len })
      gsap.to(path, {
        strokeDashoffset: 0,
        duration: 2.2,
        ease: "power2.inOut",
        scrollTrigger: { trigger: ref.current, start: "top 90%", once: true },
      })
    },
    { scope: ref },
  )
  return (
    <svg ref={ref} viewBox="0 0 1200 60" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path
        d="M0 30 H420 l14 -10 l12 10 h20 l10 -26 l14 52 l12 -40 l10 14 h30 l12 -8 l10 8 H1200"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
