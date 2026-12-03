import { Mic, ShieldCheck, FileScan, Map, Baby, KeyRound } from "lucide-react"
import { cn } from "@/lib/utils"
import { Eyebrow, Reveal, RevealHeading } from "./shared"

function Wave() {
  return (
    <div className="mt-6 flex h-14 items-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: 42 }).map((_, i) => (
        <span
          key={i}
          className="w-[3px] origin-center rounded-full bg-care-500/80 motion-safe:animate-[wave_1.4s_ease-in-out_infinite]"
          style={{ height: `${20 + Math.abs(Math.sin(i * 0.55)) * 80}%`, animationDelay: `${(i % 14) * 0.07}s` }}
        />
      ))}
    </div>
  )
}

function HeatDots() {
  const cells = [0.15, 0.3, 0.9, 0.5, 0.2, 0.35, 0.7, 1, 0.6, 0.25, 0.1, 0.45, 0.8, 0.4, 0.15, 0.2, 0.3, 0.55, 0.3, 0.1]
  return (
    <div className="mt-6 grid grid-cols-10 gap-1.5" aria-hidden="true">
      {cells.map((v, i) => (
        <span key={i} className="aspect-square rounded-md" style={{ background: `rgb(240 90 38 / ${0.08 + v * 0.75})` }} />
      ))}
    </div>
  )
}

const CARD = "group relative overflow-hidden rounded-[28px] border border-line bg-white p-7 shadow-soft transition-[transform,box-shadow] duration-500 hover:-translate-y-1 hover:shadow-lift"

export function Features() {
  return (
    <section id="features" className="py-24 sm:py-32" aria-labelledby="features-title">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Eyebrow tone="cobalt">What&rsquo;s inside</Eyebrow>
        <RevealHeading className="mt-5 max-w-3xl text-[36px] font-semibold leading-[1.04] sm:text-[48px]">
          <span id="features-title">Everything a health visit needs, nothing it doesn&rsquo;t.</span>
        </RevealHeading>

        <Reveal className="mt-14 grid auto-rows-[minmax(0,auto)] gap-5 md:grid-cols-6" stagger={0.08}>
          <article data-reveal className={cn(CARD, "md:col-span-4")}>
            <Mic className="h-5 w-5 text-care-600" />
            <h3 className="mt-5 font-display text-[24px] font-semibold tracking-[-0.02em] text-ink">Speak in Hindi, English or both</h3>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-ink-2">
              Speech becomes text in real time. Mixed sentences like &ldquo;bukhar hai, since Monday&rdquo; are understood as they are spoken.
            </p>
            <Wave />
          </article>

          <article data-reveal className={cn(CARD, "md:col-span-2 bg-gradient-to-b from-white to-care-50")}>
            <ShieldCheck className="h-5 w-5 text-care-600" />
            <h3 className="mt-5 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">Rules decide, AI explains</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">12 ICMR, WHO and NVBDCP protocols check every answer before it is shown.</p>
            <p className="num mt-6 font-display text-[56px] font-semibold leading-none tracking-[-0.04em] text-care-700">12</p>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">clinical protocols</p>
          </article>

          <article data-reveal className={cn(CARD, "md:col-span-2")}>
            <FileScan className="h-5 w-5 text-cobalt-600" />
            <h3 className="mt-5 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">Reads lab reports</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Photograph a report; haemoglobin, sugar and other values are pulled out and tracked over time.</p>
          </article>

          <article data-reveal className={cn(CARD, "md:col-span-2")}>
            <Map className="h-5 w-5 text-saffron-600" />
            <h3 className="mt-5 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">Disease map</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Cases cluster by village, so an outbreak is visible before it spreads.</p>
            <HeatDots />
          </article>

          <article data-reveal className={cn(CARD, "md:col-span-2")}>
            <Baby className="h-5 w-5 text-pink-600" />
            <h3 className="mt-5 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">Mother and child</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">ANC visits, due dates and the full UIP immunisation schedule, with reminders.</p>
          </article>

          <article data-reveal className={cn(CARD, "md:col-span-6 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center")}>
            <div className="flex items-start gap-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ink text-white"><KeyRound className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">The patient holds the key</h3>
                <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-2">A doctor sees the full history only with the patient&rsquo;s share code, and the patient can switch it off.</p>
              </div>
            </div>
            <div className="num flex gap-1.5" aria-label="Example share code">
              {"SHK-4821".split("").map((c, i) => (
                <span key={i} className="flex h-12 w-9 items-center justify-center rounded-xl border border-line bg-surface-2 text-[18px] font-semibold text-ink">{c}</span>
              ))}
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  )
}
