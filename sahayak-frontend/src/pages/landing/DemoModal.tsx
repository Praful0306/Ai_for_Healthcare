import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { motion } from "framer-motion"
import { X, Check, ArrowRight, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"

const FULL = "बुखार और सिरदर्द है · Fever and headache for 3 days, temp 38.5 °C, no appetite"
const PIPELINE = ["Listen", "Transcribe", "Find guideline", "Explain", "ICMR check", "Result"]

/** Scripted walk-through of one ASHA visit; no backend needed. */
export function DemoModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [typing, setTyping] = useState("")
  const [stage, setStage] = useState(0)

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    let typeTimer: ReturnType<typeof setInterval> | undefined
    timers.push(setTimeout(() => setStep(1), 900))
    timers.push(setTimeout(() => {
      setStep(2)
      let i = 0
      typeTimer = setInterval(() => {
        setTyping(FULL.slice(0, i++))
        if (i > FULL.length && typeTimer) clearInterval(typeTimer)
      }, 38)
    }, 1900))
    timers.push(setTimeout(() => setStep(3), 5600))
    PIPELINE.forEach((_, i) => timers.push(setTimeout(() => setStage(i + 1), 5800 + i * 450)))
    timers.push(setTimeout(() => setStep(4), 8800))
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => {
      timers.forEach(clearTimeout)
      if (typeTimer) clearInterval(typeTimer)
      window.removeEventListener("keydown", onKey)
    }
  }, [onClose])

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-title"
    >
      <motion.div
        className="max-h-[92svh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white shadow-float sm:rounded-[28px]"
        initial={{ y: 40, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 30, opacity: 0, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h3 id="demo-title" className="font-display text-[18px] font-semibold text-ink">One ASHA visit, start to finish</h3>
            <p className="text-[12.5px] text-ink-3">A scripted example with demo data</p>
          </div>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-2 text-ink-2 hover:bg-surface-3" aria-label="Close demo">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2/70 p-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-saffron-100 font-display text-[13px] font-semibold text-saffron-700">PD</span>
            <div>
              <p className="text-[14px] font-semibold text-ink">Priya Devi · 28 · F · Rampur</p>
              <p className="text-[12px] text-ink-3">Last visit two weeks ago</p>
            </div>
            {step >= 1 && (
              <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="ml-auto rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                Selected
              </motion.span>
            )}
          </div>

          {step >= 2 && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-ink-3">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> Recording symptoms
              </div>
              <div className="flex h-10 items-center justify-center gap-[3px]" aria-hidden="true">
                {Array.from({ length: 40 }).map((_, i) => (
                  <span key={i} className="w-[3px] rounded-full bg-care-500 motion-safe:animate-[wave_1.2s_ease-in-out_infinite]" style={{ height: `${25 + Math.abs(Math.sin(i * 0.7)) * 75}%`, animationDelay: `${(i % 10) * 0.08}s` }} />
                ))}
              </div>
              <p className="mt-2 min-h-[44px] rounded-xl bg-surface-2/70 p-3 font-devanagari text-[13.5px] text-ink">
                {typing}
                <span className="animate-pulse">|</span>
              </p>
            </motion.div>
          )}

          {step >= 3 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Processing</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PIPELINE.map((s, i) => (
                  <span
                    key={s}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors duration-300",
                      i < stage ? "bg-care-600 text-white" : "bg-surface-2 text-ink-3",
                    )}
                  >
                    {i < stage && <Check className="h-3 w-3" strokeWidth={3} />}
                    {s}
                  </span>
                ))}
              </div>
            </motion.div>
          )}

          {step >= 4 && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-2xl border border-amber-200">
              <div className="bg-gradient-to-br from-amber-50 to-saffron-50 p-4">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" /> Medium risk
                </div>
                <p className="mt-1 font-display text-[19px] font-semibold text-ink">Suspected dengue fever</p>
              </div>
              <div className="space-y-3 p-4">
                <p className="text-[13.5px] leading-relaxed text-ink-2">NS1 antigen test advised. Oral fluids, paracetamol by weight, watch the platelet count. Refer to the PHC within 24 hours.</p>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">ICMR checked</span>
                  <span className="rounded-full bg-cobalt-50 px-2.5 py-1 text-[11px] font-semibold text-cobalt-700">4 of 4 rules matched</span>
                  <span className="rounded-full bg-saffron-50 px-2.5 py-1 text-[11px] font-semibold text-saffron-700">Saved offline</span>
                </div>
              </div>
            </motion.div>
          )}
        </div>

        <div className="px-6 pb-6">
          <button
            onClick={() => navigate("/auth?role=asha")}
            className="group flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-[14.5px] font-semibold text-white"
          >
            Try it in the ASHA app
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
