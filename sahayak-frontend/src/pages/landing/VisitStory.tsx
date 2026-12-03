import { useRef } from "react"
import { Mic, ListChecks, Stethoscope, RefreshCw, Check, CloudOff, Cloud, AlertTriangle } from "lucide-react"
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { Eyebrow, RevealHeading } from "./shared"

const STEPS = [
  {
    key: "speak",
    icon: Mic,
    title: "Say it out loud",
    body: "The ASHA worker talks and Sahayak writes it down: Hindi, English, or both in one sentence. No typing, no forms first.",
  },
  {
    key: "check",
    icon: ListChecks,
    title: "Checked against the rulebook",
    body: "Symptoms and vitals run through 12 deterministic ICMR and WHO protocols. The AI explains in plain words; the rules make the call.",
  },
  {
    key: "decide",
    icon: Stethoscope,
    title: "One clear next step",
    body: "A risk level, the reasons behind it, and where to go: care at home, the PHC within 24 hours, or an emergency referral.",
  },
  {
    key: "sync",
    icon: RefreshCw,
    title: "Saved now, synced later",
    body: "No signal? The visit stays on the phone and reaches the doctor's dashboard the moment the network returns.",
  },
] as const

const RULES = [
  { label: "Temperature above 38 °C", ok: true },
  { label: "Fever for 3 days", ok: true },
  { label: "Danger signs (fits, breathlessness)", ok: false, note: "none" },
  { label: "Dengue screen", ok: true, note: "NS1 test advised" },
]

function Bars() {
  return (
    <div className="flex h-20 items-center justify-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: 34 }).map((_, i) => (
        <span
          key={i}
          data-bar
          className="w-[4px] rounded-full bg-care-500"
          style={{ height: `${18 + Math.abs(Math.sin(i * 0.9) * 46) + (i % 5) * 4}%`, opacity: 0.35 + (i % 4) * 0.16 }}
        />
      ))}
    </div>
  )
}

function Phone() {
  return (
    <div className="relative mx-auto w-[300px] sm:w-[330px]">
      <div className="absolute -inset-10 rounded-[60px] bg-care-200/40 blur-3xl" aria-hidden="true" />
      <div className="relative rounded-[46px] border border-ink/10 bg-ink p-[10px] shadow-float">
        <div className="relative h-[600px] overflow-hidden rounded-[37px] bg-canvas">
          {/* status bar */}
          <div className="flex items-center justify-between px-7 pt-4 text-[11px] font-semibold text-ink">
            <span className="num">9:41</span>
            <span className="h-5 w-20 rounded-full bg-ink" />
            <span data-signal className="flex items-end gap-[2px]" aria-hidden="true">
              {[4, 7, 10, 13].map((h, i) => (
                <span key={i} data-signal-bar className="w-[3px] rounded-sm bg-ink" style={{ height: h }} />
              ))}
            </span>
          </div>

          {/* app header */}
          <div className="mt-4 flex items-center gap-3 px-5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron-100 font-display text-[13px] font-semibold text-saffron-700">PD</span>
            <div>
              <p className="text-[13px] font-semibold text-ink">Priya Devi · 28 · F</p>
              <p className="text-[11px] text-ink-3">Rampur · visit 3</p>
            </div>
          </div>

          {/* screens */}
          <div className="relative mt-5 h-[480px] px-5">
            {/* speak */}
            <div data-screen="speak" className="absolute inset-x-5 top-0">
              <div className="rounded-3xl border border-line bg-white p-5 shadow-soft">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-care-700">Recording</p>
                <Bars />
                <p lang="hi" className="font-devanagari text-[16px] leading-relaxed text-ink">
                  &ldquo;तीन दिन से बुखार है, सिर में दर्द, खाना नहीं खा रही&rdquo;
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-ink-3">Fever for three days, headache, not eating.</p>
              </div>
              <div className="mt-6 flex justify-center">
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-care-600 text-white shadow-lift">
                  <span className="absolute inset-0 animate-ping rounded-full bg-care-500/40" />
                  <Mic className="relative h-6 w-6" />
                </span>
              </div>
            </div>

            {/* check */}
            <div data-screen="check" className="absolute inset-x-5 top-0">
              <div className="rounded-3xl border border-line bg-white p-5 shadow-soft">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">ICMR fever protocol</p>
                <ul className="mt-3 space-y-2.5">
                  {RULES.map((r) => (
                    <li key={r.label} data-rule className="flex items-start gap-3 rounded-xl bg-surface-2/70 p-3">
                      <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white", r.ok ? "bg-emerald-500" : "bg-ink-4")}>
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span className="text-[13px] leading-snug text-ink">
                        {r.label}
                        {r.note && <span className="block text-[11.5px] text-ink-3">{r.note}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* decide */}
            <div data-screen="decide" className="absolute inset-x-5 top-0">
              <div className="overflow-hidden rounded-3xl border border-amber-200 bg-white shadow-soft">
                <div className="bg-gradient-to-br from-amber-50 to-saffron-50 p-5">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" /> Medium risk
                  </div>
                  <p className="mt-2 font-display text-[22px] font-semibold leading-tight text-ink">Suspected viral fever</p>
                  <p className="mt-1 text-[12.5px] text-ink-2">Dengue not ruled out</p>
                </div>
                <div className="space-y-3 p-5">
                  <div className="rounded-xl border border-line p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Next step</p>
                    <p className="mt-1 text-[14px] font-semibold text-ink">Refer to PHC within 24 hours</p>
                  </div>
                  <div className="rounded-xl border border-line p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Until then</p>
                    <p className="mt-1 text-[13px] leading-snug text-ink-2">Paracetamol by weight, fluids, watch for bleeding or vomiting.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* sync */}
            <div data-screen="sync" className="absolute inset-x-5 top-0">
              <div className="rounded-3xl border border-line bg-white p-5 shadow-soft">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Saved visits</p>
                  <span data-sync-pill className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    <CloudOff className="h-3 w-3" /> Offline
                  </span>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {["Priya Devi · fever", "Ramesh K. · cough", "Sunita · ANC visit"].map((v) => (
                    <li key={v} data-queue className="flex items-center justify-between rounded-xl bg-surface-2/70 p-3 text-[13px] text-ink">
                      {v}
                      <span data-queue-state className="text-[11px] font-semibold text-ink-3">on phone</span>
                    </li>
                  ))}
                </ul>
                <div data-synced className="mt-5 flex items-center gap-2 rounded-xl bg-care-50 p-3 text-[13px] font-semibold text-care-800">
                  <Cloud className="h-4 w-4" /> 3 visits reached Dr. Mehra&rsquo;s dashboard
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function VisitStory() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const reduced = prefersReducedMotion()
      const screens = ["speak", "check", "decide", "sync"].map((k) => `[data-screen="${k}"]`)
      const mm = gsap.matchMedia()

      // desktop: pin the stage and scrub through four states
      mm.add("(min-width: 1024px)", () => {
        gsap.set(screens.slice(1), { autoAlpha: 0, y: 40, scale: 0.96 })
        gsap.set("[data-step]", { opacity: 0.32 })
        gsap.set('[data-step="0"]', { opacity: 1 })

        const tl = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          scrollTrigger: {
            trigger: "[data-stage]",
            start: "top top",
            end: "+=2600",
            pin: true,
            scrub: reduced ? true : 0.8,
            snap: reduced ? undefined : { snapTo: [0, 0.33, 0.66, 1], duration: 0.5, ease: "power2.inOut" },
          },
        })

        tl.to("[data-progress]", { scaleY: 1, ease: "none", duration: 3 }, 0)
        tl.to("[data-bar]", { scaleY: 0.35, stagger: { each: 0.01, from: "center" }, duration: 0.3 }, 0.3)

        const swap = (from: number, to: number, at: number) => {
          tl.to(screens[from], { autoAlpha: 0, y: -40, scale: 0.96, duration: 0.45 }, at)
            .to(screens[to], { autoAlpha: 1, y: 0, scale: 1, duration: 0.55, ease: "expo.out" }, at + 0.2)
            .to(`[data-step="${from}"]`, { opacity: 0.32, duration: 0.3 }, at)
            .to(`[data-step="${to}"]`, { opacity: 1, duration: 0.3 }, at + 0.15)
        }
        swap(0, 1, 0.7)
        tl.from("[data-rule]", { x: 24, opacity: 0, stagger: 0.12, duration: 0.4, ease: "expo.out" }, 1.0)
        swap(1, 2, 1.7)
        swap(2, 3, 2.4)
        // the signal comes back: bars light up, queue clears
        tl.fromTo("[data-signal-bar]", { opacity: 0.2 }, { opacity: 1, stagger: 0.06, duration: 0.2 }, 2.75)
          .to("[data-queue-state]", { color: "#0B7C71", stagger: 0.06, duration: 0.2 }, 2.8)
          .from("[data-synced]", { y: 14, opacity: 0, duration: 0.3, ease: "expo.out" }, 2.85)
      })

      // mobile: steps reveal in place, no pinning
      mm.add("(max-width: 1023px)", () => {
        if (reduced) return
        gsap.utils.toArray<HTMLElement>("[data-step]").forEach((el) => {
          gsap.from(el, { y: 30, opacity: 0, duration: 0.8, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 85%", once: true } })
        })
      })

      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section ref={root} id="visit" className="relative bg-white" aria-labelledby="visit-title">
      <div data-stage className="relative mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:flex lg:h-[100svh] lg:items-center lg:pb-0 lg:pt-20">
        <div className="grid w-full items-center gap-14 lg:grid-cols-[1fr_auto] lg:gap-20">
          <div>
            <Eyebrow>How a visit works</Eyebrow>
            <RevealHeading className="mt-5 max-w-xl text-[36px] font-semibold leading-[1.04] sm:text-[48px]">
              <span id="visit-title">From a sentence in Hindi to a referral, in under a minute.</span>
            </RevealHeading>

            <ol className="relative mt-12 space-y-8 pl-10">
              {/* progress rail */}
              <span className="absolute bottom-2 left-[13px] top-2 w-[2px] rounded-full bg-line" aria-hidden="true" />
              <span
                data-progress
                className="absolute left-[13px] top-2 h-[calc(100%-16px)] w-[2px] origin-top scale-y-0 rounded-full bg-gradient-to-b from-care-500 via-care-500 to-saffron-500 max-lg:hidden"
                aria-hidden="true"
              />
              {STEPS.map((s, i) => {
                const Icon = s.icon
                return (
                  <li key={s.key} data-step={i} className="relative">
                    <span className="absolute -left-10 top-0 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-care-700 shadow-soft">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <p className="num text-[11px] font-semibold text-ink-3">Step {i + 1} of 4</p>
                    <h3 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">{s.title}</h3>
                    <p className="mt-2 max-w-md text-[15px] leading-relaxed text-ink-2">{s.body}</p>
                  </li>
                )
              })}
            </ol>
          </div>

          <div className="max-lg:hidden">
            <Phone />
          </div>
        </div>
      </div>
    </section>
  )
}
