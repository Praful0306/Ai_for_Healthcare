/**
 * Motion system: one place for GSAP plugin registration, easing and timing.
 * Natural-motion rules: entrances ease out (expo), exits ease in, moves between
 * rests use an S-curve, groups stagger 40–70 ms with seeded jitter, and every
 * animation collapses to a fade (or nothing) under prefers-reduced-motion.
 */
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { SplitText } from "gsap/SplitText"
import { useGSAP } from "@gsap/react"

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP)

export { gsap, ScrollTrigger, SplitText, useGSAP }

export const EASE = {
  enter: "expo.out",
  exit: "power3.in",
  move: "power2.inOut",
  pop: "back.out(1.6)",
  settle: "elastic.out(1, 0.6)",
} as const

export const DUR = { fast: 0.18, normal: 0.32, slow: 0.6, hero: 1.1 } as const

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** Seeded jitter so staggers look organic but render the same every time. */
export function jitter(i: number, amount = 0.2, seed = 7): number {
  const x = Math.sin((i + 1) * 12.9898 * seed) * 43758.5453
  return (x - Math.floor(x) - 0.5) * 2 * amount
}

/** Stagger with ±jitter, in seconds. */
export function staggerAt(i: number, step = 0.06, amount = 0.2): number {
  return Math.max(0, i * step * (1 + jitter(i, amount)))
}
