import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowRight, Play, ShieldCheck, Languages, WifiOff, Mic, CloudOff } from "lucide-react"
import { gsap, ScrollTrigger, SplitText, useGSAP, prefersReducedMotion } from "@/lib/motion"
import { Eyebrow } from "./shared"

const VoiceOrb = lazy(() => import("@/components/three/VoiceOrb"))

const TRANSCRIPT = "बुखार और सिरदर्द, तीन दिन से…"

export function Hero({ onDemo }: { onDemo: () => void }) {
  const navigate = useNavigate()
  const root = useRef<HTMLElement>(null)
  const progressRef = useRef(0)
  const [typed, setTyped] = useState(() => (prefersReducedMotion() ? TRANSCRIPT : ""))

  // transcript chip types itself, then loops
  useEffect(() => {
    if (prefersReducedMotion()) return
    let i = 0
    let timer: ReturnType<typeof setTimeout>
    const step = () => {
      i = i > TRANSCRIPT.length + 18 ? 0 : i + 1
      setTyped(TRANSCRIPT.slice(0, Math.min(i, TRANSCRIPT.length)))
      timer = setTimeout(step, i === 0 ? 600 : 75 + Math.random() * 60)
    }
    timer = setTimeout(step, 1600)
    return () => clearTimeout(timer)
  }, [])

  useGSAP(
    () => {
      const reduced = prefersReducedMotion()
      const split = SplitText.create("[data-hero-title]", { type: "lines", mask: "lines", linesClass: "pb-[0.16em] -mb-[0.1em]" })

      if (!reduced) {
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } })
        tl.from("[data-hero-nav]", { y: -24, opacity: 0, duration: 0.9 }, 0)
          .from("[data-hero-eyebrow]", { y: 14, opacity: 0, duration: 0.8 }, 0.15)
          .from(split.lines, { yPercent: 105, duration: 1.15, stagger: 0.09 }, 0.22)
          .from("[data-hero-sub]", { y: 18, opacity: 0, duration: 0.9 }, 0.62)
          // CTAs: tiny anticipation dip, then a confident pop
          .from("[data-hero-cta] > *", { y: 16, scale: 0.94, opacity: 0, duration: 0.8, ease: "back.out(1.7)", stagger: 0.08 }, 0.78)
          .from("[data-hero-proof] > *", { y: 10, opacity: 0, duration: 0.7, stagger: 0.06 }, 0.95)
          .from("[data-orb]", { scale: 0.82, opacity: 0, duration: 1.8, ease: "expo.out" }, 0.1)
          .from("[data-chip]", {
            opacity: 0,
            scale: 0.6,
            x: (i) => [60, -70, 70, -50][i % 4],
            y: (i) => [40, 30, -30, -40][i % 4],
            duration: 1.1,
            ease: "back.out(1.4)",
            stagger: 0.14,
          }, 0.9)

        // chips keep a slow, offset drift (moving hold)
        gsap.utils.toArray<HTMLElement>("[data-chip]").forEach((el, i) => {
          gsap.to(el, {
            y: `+=${8 + (i % 2) * 5}`,
            x: `+=${i % 2 ? -4 : 4}`,
            duration: 3.2 + i * 0.45,
            ease: "sine.inOut",
            repeat: -1,
            yoyo: true,
            delay: 2 + i * 0.3,
          })
        })
      }

      // scroll: copy drifts up and fades, orb calms and lifts
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => {
          progressRef.current = self.progress
        },
      })
      if (!reduced) {
        gsap.to("[data-hero-copy]", {
          yPercent: -18,
          opacity: 0.2,
          ease: "none",
          scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
        })
        gsap.to("[data-chip-layer]", {
          yPercent: -10,
          ease: "none",
          scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
        })
      }
      return () => split.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} className="relative overflow-hidden pb-16 pt-32 sm:pt-36 lg:min-h-[100svh] lg:pb-10" aria-labelledby="hero-title">
      {/* atmosphere */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_70%_60%_at_60%_40%,black,transparent)]" />
        <div className="absolute -right-40 -top-40 h-[640px] w-[640px] rounded-full bg-care-100/70 blur-[120px]" />
        <div className="absolute -bottom-40 left-1/3 h-[420px] w-[520px] rounded-full bg-saffron-100/60 blur-[120px]" />
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
        {/* copy */}
        <div data-hero-copy className="relative z-10">
          <div data-hero-eyebrow>
            <Eyebrow>Voice-first care for rural India</Eyebrow>
          </div>

          <h1
            id="hero-title"
            data-hero-title
            className="mt-6 font-display text-[44px] font-semibold leading-[0.98] tracking-[-0.035em] text-ink sm:text-[64px] lg:text-[62px] xl:text-[76px]"
          >
            Care that <span className="text-care-600">listens</span>,
            <br />
            even when the
            <br />
            network <span className="whitespace-nowrap underline decoration-saffron-400 decoration-[0.08em] underline-offset-[0.14em]">doesn&rsquo;t.</span>
          </h1>

          <p data-hero-sub className="mt-7 max-w-[34rem] text-[17px] leading-relaxed text-ink-2 sm:text-[18px]">
            An ASHA worker describes the patient&rsquo;s symptoms in Hindi or English. Sahayak checks them against
            12 ICMR and WHO protocols, explains the risk, and keeps the visit on the phone until the signal comes back.
          </p>
          <p data-hero-sub lang="hi" className="mt-3 font-devanagari text-[15px] text-ink-3">
            बोलिए, सहायक सुन रहा है।
          </p>

          <div data-hero-cta className="mt-9 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={onDemo}
              className="group relative inline-flex h-[52px] items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-saffron-500 px-6 text-[15px] font-semibold text-white shadow-[0_14px_30px_-12px_rgb(240_90_38/0.7)] transition-transform duration-300 hover:-translate-y-0.5"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
                <Play className="h-3.5 w-3.5 fill-white" />
              </span>
              Watch a visit
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            </button>
            <button
              onClick={() => navigate("/auth")}
              className="group inline-flex h-[52px] items-center justify-center gap-2 rounded-2xl border border-line-strong bg-white/70 px-6 text-[15px] font-semibold text-ink backdrop-blur transition-colors hover:border-ink/30 hover:bg-white"
            >
              Open Sahayak
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </button>
          </div>

          <ul data-hero-proof className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[13.5px] font-medium text-ink-2">
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-care-600" />12 ICMR &amp; WHO protocols</li>
            <li className="flex items-center gap-2"><Languages className="h-4 w-4 text-care-600" />Hindi + English voice</li>
            <li className="flex items-center gap-2"><WifiOff className="h-4 w-4 text-care-600" />Works offline</li>
          </ul>
        </div>

        {/* orb */}
        <div className="relative mx-auto aspect-square w-full max-w-[560px] lg:-mr-10">
          <div className="pointer-events-none absolute inset-[18%] rounded-full bg-care-300/40 blur-[70px]" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-[6%] left-1/2 h-8 w-[46%] -translate-x-1/2 rounded-[50%] bg-care-900/15 blur-2xl" aria-hidden="true" />
          <div data-orb className="absolute inset-[4%]">
            <Suspense fallback={<div className="h-full w-full rounded-full bg-gradient-to-br from-white via-care-100 to-care-500 opacity-60" />}>
              <VoiceOrb className="h-full w-full" progressRef={progressRef} />
            </Suspense>
          </div>

          <div data-chip-layer className="pointer-events-none absolute inset-0" aria-hidden="true">
            {/* 1 · speech */}
            <div data-chip className="absolute left-[-2%] top-[14%] w-[min(250px,60%)] rounded-2xl border border-white/80 bg-white/85 p-3.5 shadow-float backdrop-blur-md">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-care-700">
                <span className="relative flex h-5 w-5 items-center justify-center rounded-full bg-care-50">
                  <Mic className="h-3 w-3" />
                  <span className="absolute inset-0 animate-ping rounded-full bg-care-400/30" />
                </span>
                Listening
              </div>
              <p lang="hi" className="mt-2 min-h-[22px] font-devanagari text-[15px] font-medium text-ink">
                {typed}
                <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-care-500" />
              </p>
            </div>

            {/* 2 · rules */}
            <div data-chip className="absolute right-[-3%] top-[30%] rounded-2xl border border-white/80 bg-white/85 px-3.5 py-3 shadow-float backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">ICMR check</p>
              <div className="mt-1.5 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[11px] text-white">✓</span>
                Fever protocol · 4 of 4 rules
              </div>
            </div>

            {/* 3 · decision */}
            <div data-chip className="absolute bottom-[16%] right-[2%] w-[min(230px,58%)] rounded-2xl border border-white/80 bg-white/90 p-3.5 shadow-float backdrop-blur-md">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Risk</p>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">MEDIUM</span>
              </div>
              <p className="mt-1.5 text-[13.5px] font-semibold leading-snug text-ink">Refer to PHC within 24 h</p>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full w-[58%] rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-amber-500" />
              </div>
            </div>

            {/* 4 · offline */}
            <div data-chip className="absolute bottom-[8%] left-[4%] flex items-center gap-2.5 rounded-full border border-white/80 bg-white/90 py-2 pl-2 pr-4 shadow-float backdrop-blur-md">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-saffron-50 text-saffron-600">
                <CloudOff className="h-3.5 w-3.5" />
              </span>
              <span className="text-[13px] font-semibold text-ink">Saved on phone · syncs later</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
