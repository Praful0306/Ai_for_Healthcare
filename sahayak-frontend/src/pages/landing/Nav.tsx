import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUpRight, Menu, X } from "lucide-react"
import { Logo } from "@/components/brand/Logo"
import { cn } from "@/lib/utils"

const LINKS = [
  { label: "How it works", href: "#visit" },
  { label: "Who it's for", href: "#roles" },
  { label: "Offline", href: "#offline" },
  { label: "Features", href: "#features" },
]

export function Nav({ onDemo }: { onDemo: () => void }) {
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const go = (href: string) => {
    setOpen(false)
    document.querySelector(href)?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-6" data-hero-nav>
      <nav
        className={cn(
          "mx-auto flex h-16 max-w-6xl items-center gap-4 rounded-2xl px-4 transition-[background,box-shadow,border-color] duration-500 sm:px-5",
          scrolled ? "border border-line bg-white/80 shadow-lift backdrop-blur-xl" : "border border-transparent",
        )}
        aria-label="Primary"
      >
        <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Sahayak home">
          <Logo />
        </button>

        <ul className="ml-6 hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <button
                onClick={() => go(l.href)}
                className="rounded-lg px-3 py-2 text-[14px] font-medium text-ink-2 transition-colors hover:bg-ink/[0.04] hover:text-ink"
              >
                {l.label}
              </button>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => navigate("/auth")}
            className="hidden h-10 rounded-xl px-4 text-[14px] font-semibold text-ink-2 transition-colors hover:text-ink sm:block"
          >
            Sign in
          </button>
          <button
            onClick={() => navigate("/auth")}
            className="group hidden h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-[14px] font-semibold text-white shadow-soft transition-transform duration-200 hover:-translate-y-px sm:inline-flex"
          >
            Open Sahayak
            <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white/80 md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-2 max-w-6xl rounded-2xl border border-line bg-white p-2 shadow-float md:hidden"
          >
            {LINKS.map((l) => (
              <button key={l.href} onClick={() => go(l.href)} className="block w-full rounded-xl px-4 py-3 text-left text-[15px] font-medium text-ink hover:bg-surface-2">
                {l.label}
              </button>
            ))}
            <div className="mt-1 grid grid-cols-2 gap-2 border-t border-line p-2 pt-3">
              <button onClick={() => { setOpen(false); onDemo() }} className="h-11 rounded-xl border border-line text-[14px] font-semibold text-ink">
                Watch a visit
              </button>
              <button onClick={() => navigate("/auth")} className="h-11 rounded-xl bg-ink text-[14px] font-semibold text-white">
                Open Sahayak
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
