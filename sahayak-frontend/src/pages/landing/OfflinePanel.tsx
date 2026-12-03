import { useRef } from "react"
import { Database, RotateCw, Cpu } from "lucide-react"
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/motion"
import { Eyebrow, RevealHeading } from "./shared"

const POINTS = [
  { icon: Database, title: "Saved on the phone first", body: "Every visit is written to the device before anything else happens." },
  { icon: Cpu, title: "Rules run without the cloud", body: "The ICMR protocol checks work with zero bars, so the risk level is never missing." },
  { icon: RotateCw, title: "Syncs itself", body: "When signal returns, queued visits upload in the background and the doctor sees them." },
]

export function OfflinePanel() {
  const ref = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      // signal bars fall away one by one, then the "saved" pill lands
      const tl = gsap.timeline({ scrollTrigger: { trigger: "[data-signal-demo]", start: "top 75%", once: true } })
      tl.to("[data-sig]", { opacity: 0.15, scaleY: 0.4, transformOrigin: "bottom", stagger: { each: 0.18, from: "end" }, duration: 0.4, ease: "power2.in" })
        .from("[data-saved]", { y: 16, scale: 0.9, opacity: 0, duration: 0.7, ease: "back.out(1.6)" }, "-=0.1")
        .from("[data-queue-dot]", { scale: 0, stagger: 0.08, duration: 0.4, ease: "back.out(2)" }, "-=0.3")
      gsap.from("[data-offline-point]", {
        y: 30, opacity: 0, duration: 0.9, ease: "expo.out", stagger: 0.1,
        scrollTrigger: { trigger: "[data-offline-points]", start: "top 85%", once: true },
      })
    },
    { scope: ref },
  )

  return (
    <section ref={ref} id="offline" className="px-3 sm:px-5" aria-labelledby="offline-title">
      <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[36px] bg-care-800 px-6 py-20 text-white sm:px-12 sm:py-24">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-32 top-0 h-[520px] w-[520px] rounded-full bg-care-500/40 blur-[120px]" />
          <div className="absolute -bottom-40 right-0 h-[420px] w-[520px] rounded-full bg-saffron-500/25 blur-[120px]" />
          <div className="absolute inset-0 opacity-[0.08] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
        </div>

        <div className="relative grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Eyebrow tone="white">Offline first</Eyebrow>
            <RevealHeading className="mt-5 text-[38px] font-semibold leading-[1.02] !text-white sm:text-[54px]">
              <span id="offline-title">Built for one bar of signal. Or none.</span>
            </RevealHeading>
            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-care-100">
              Rural clinics lose the network every day. Sahayak treats that as normal, not as an error screen.
            </p>
          </div>

          <div data-signal-demo className="relative mx-auto w-full max-w-sm">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-care-100">Network</p>
                <div className="flex items-end gap-1.5" aria-hidden="true">
                  {[10, 16, 22, 28].map((h, i) => (
                    <span key={i} data-sig className="w-2 rounded-sm bg-white" style={{ height: h }} />
                  ))}
                </div>
              </div>
              <div data-saved className="mt-6 rounded-2xl bg-white p-4 text-ink shadow-float">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Visit saved on this phone</p>
                <p className="mt-1 font-display text-[20px] font-semibold">Priya Devi · fever</p>
                <div className="mt-3 flex items-center gap-2 text-[12.5px] text-ink-2">
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => <span key={i} data-queue-dot className="h-2 w-2 rounded-full bg-saffron-500" />)}
                  </span>
                  3 visits waiting to sync
                </div>
              </div>
            </div>
          </div>
        </div>

        <div data-offline-points className="relative mt-16 grid gap-4 border-t border-white/15 pt-10 sm:grid-cols-3">
          {POINTS.map((p) => {
            const Icon = p.icon
            return (
              <div key={p.title} data-offline-point className="rounded-2xl p-1">
                <Icon className="h-5 w-5 text-saffron-300" />
                <h3 className="mt-4 text-[17px] font-semibold text-white">{p.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-care-100">{p.body}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
