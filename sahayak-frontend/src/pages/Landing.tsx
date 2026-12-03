import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { AnimatePresence } from "framer-motion"
import { useStore } from "@/store/useStore"
import { applyRole } from "@/lib/theme"
import { ScrollTrigger } from "@/lib/motion"
import { Nav } from "./landing/Nav"
import { Hero } from "./landing/Hero"
import { VisitStory } from "./landing/VisitStory"
import { Roles } from "./landing/Roles"
import { OfflinePanel } from "./landing/OfflinePanel"
import { Features } from "./landing/Features"
import { Closing } from "./landing/Closing"
import { DemoModal } from "./landing/DemoModal"

const FACTS = [
  "900M+ people in rural India",
  "About 10 lakh ASHA workers",
  "12 ICMR & WHO protocols",
  "Hindi · English voice",
  "Patient · ASHA · Doctor",
  "Offline first, sync later",
]

export default function Landing() {
  const navigate = useNavigate()
  const { isAuthenticated, user } = useStore()
  const [demoOpen, setDemoOpen] = useState(false)

  useEffect(() => {
    if (isAuthenticated && user?.role) navigate("/" + user.role)
  }, [isAuthenticated, user, navigate])

  useEffect(() => {
    applyRole("patient")
    // fonts change line breaks; recompute pinned positions once they load
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
  }, [])

  useEffect(() => {
    document.body.style.overflow = demoOpen ? "hidden" : ""
    return () => { document.body.style.overflow = "" }
  }, [demoOpen])

  return (
    <div className="min-h-screen overflow-x-clip bg-canvas text-ink">
      <Nav onDemo={() => setDemoOpen(true)} />
      <main>
        <Hero onDemo={() => setDemoOpen(true)} />

        {/* fact ticker */}
        <div className="border-y border-line bg-white/70 py-4 backdrop-blur" aria-label="Key facts">
          <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
            <div className="flex w-max motion-safe:animate-marquee">
              {[...FACTS, ...FACTS].map((f, i) => (
                <span key={i} className="mx-8 flex items-center gap-8 whitespace-nowrap font-display text-[17px] font-medium tracking-[-0.01em] text-ink-2">
                  {f}
                  <span className="text-saffron-400" aria-hidden="true">✦</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <VisitStory />
        <Roles />
        <OfflinePanel />
        <Features />
        <Closing />
      </main>

      <AnimatePresence>{demoOpen && <DemoModal onClose={() => setDemoOpen(false)} />}</AnimatePresence>
    </div>
  )
}
