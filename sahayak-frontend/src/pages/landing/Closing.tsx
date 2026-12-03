import { useNavigate } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { Logo } from "@/components/brand/Logo"
import { PulseLine, Reveal, RevealHeading } from "./shared"

const STACK = ["React 19", "FastAPI", "Neon Postgres", "IndexedDB", "Service Worker", "FAISS search", "Whisper speech", "Firebase Auth", "ICMR protocols"]

export function Closing() {
  const navigate = useNavigate()
  return (
    <>
      {/* stack marquee */}
      <section className="border-y border-line bg-white py-6" aria-label="Built with">
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
          <div className="flex w-max motion-safe:animate-marquee">
            {[...STACK, ...STACK].map((s, i) => (
              <span key={i} className="mx-6 flex items-center gap-6 whitespace-nowrap text-[15px] font-semibold text-ink-3">
                {s}
                <span className="h-1 w-1 rounded-full bg-care-400" />
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* closing CTA */}
      <section className="relative overflow-hidden py-28 sm:py-36">
        <PulseLine className="absolute left-0 top-6 h-14 w-full text-care-300" />
        <Reveal className="relative mx-auto max-w-3xl px-5 text-center sm:px-8">
          <RevealHeading className="text-[40px] font-semibold leading-[1.02] sm:text-[64px]">
            Give every village a second opinion.
          </RevealHeading>
          <p data-reveal className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-ink-2">
            Sign in as an ASHA worker, patient or doctor. The demo accounts work without a backend.
          </p>
          <div data-reveal className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              onClick={() => navigate("/auth")}
              className="group inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-ink px-7 text-[15px] font-semibold text-white shadow-lift transition-transform duration-300 hover:-translate-y-0.5"
            >
              Open Sahayak
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => navigate("/auth?role=asha")}
              className="inline-flex h-14 items-center justify-center rounded-2xl border border-line-strong bg-white px-7 text-[15px] font-semibold text-ink transition-colors hover:bg-surface-2"
            >
              Try the ASHA demo
            </button>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 sm:px-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-[14px] leading-relaxed text-ink-3">
              Voice-first clinical support for ASHA workers, patients and doctors. Built for Asteria 2026.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-2 text-[14px]">
            {[["How it works", "#visit"], ["Who it's for", "#roles"], ["Offline", "#offline"], ["Features", "#features"]].map(([l, h]) => (
              <button key={h} onClick={() => document.querySelector(h)?.scrollIntoView({ behavior: "smooth" })} className="text-left font-medium text-ink-2 hover:text-ink">
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-6xl px-5 py-6 text-[12.5px] leading-relaxed text-ink-3 sm:px-8">
            Sahayak supports health workers. It does not replace a doctor&rsquo;s examination or diagnosis. In an emergency, call 108.
          </p>
        </div>
      </footer>
    </>
  )
}
