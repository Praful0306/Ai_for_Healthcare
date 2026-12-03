import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import {
  Users, Mic, Map, CheckSquare, Trophy, Star, Zap,
  AlertTriangle, Bell, Send, PhoneIncoming, PhoneOutgoing,
  Heart, ClipboardList, Clock, MapPin, UserCheck, Phone,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { RiskBadge } from "@/components/shared/RiskBadge"
import { useStore } from "@/store/useStore"
import {
  getMyPatients, getAnalyticsStats, getDeepImpact,
  getAshaCallLogs,
  type Patient, type AshaCallLog,
} from "@/lib/api"
import { formatDate } from "@/lib/utils"
import { isDemoMode, demoGet, demoCallLogs, onSync } from "@/lib/demoStore"
import { triggerAlert, sendSMS } from "@/lib/makecom"
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts"
import { PageHero, StatCard, ActionTile, CountUp } from "@/components/dashboard/kit"
import { riseGroup, rise } from "@/lib/variants"
import { CHART_COLORS, CHART_TOOLTIP } from "@/lib/theme"

// ─── Constants ───────────────────────────────────────────────────────────────
const COLORS = CHART_COLORS

// ── Omnidim ASHA widget loader ────────────────────────────────────────────────
function useOmnidimAshaWidget() {
  useEffect(() => {
    const src = import.meta.env.VITE_OMNIDIM_WIDGET_SRC as string | undefined
    if (!src) return
    const id = "omnidim-asha-widget"
    if (document.getElementById(id)) return
    const s = document.createElement("script")
    s.id = id
    s.src = src
    s.setAttribute("data-agent-id", (import.meta.env.VITE_OMNIDIM_ASHA_AGENT_ID as string) || "149113")
    s.async = true
    document.body.appendChild(s)
    return () => { try { document.body.removeChild(s) } catch { /**/ } }
  }, [])
}

function openOmnidimWidget() {
  const w = window as unknown as Record<string, unknown>
  for (const key of ["omnidimChat", "OmnidimWidget", "omnidim", "OmnidimChat"]) {
    const api = w[key] as { open?: () => void; show?: () => void } | undefined
    if (typeof api?.open  === "function") { api.open();  return true }
    if (typeof api?.show  === "function") { api.show();  return true }
  }
  for (const sel of ["#omnidim-chat-button","#omnidim-widget-button","[id^='omnidim']","[class*='omnidim'][class*='button']"]) {
    const el = document.querySelector<HTMLElement>(sel)
    if (el) { el.click(); return true }
  }
  return false
}

const MOCK_PATIENTS: Patient[] = [
  { id: 1, name: "Priya Devi",   age: 28, gender: "F", village: "Rampur",    risk_level: "HIGH",      diagnosis: "Suspected Dengue" },
  { id: 2, name: "Rajesh Kumar", age: 45, gender: "M", village: "Sitapur",   risk_level: "MEDIUM",    diagnosis: "Hypertension" },
  { id: 3, name: "Sunita Bai",   age: 32, gender: "F", village: "Rampur",    risk_level: "LOW",       diagnosis: "Anaemia" },
  { id: 4, name: "Arun Singh",   age: 8,  gender: "M", village: "Hardoi",    risk_level: "HIGH",      diagnosis: "Malaria Suspect" },
  { id: 5, name: "Meera Devi",   age: 25, gender: "F", village: "Rampur",    risk_level: "LOW",       diagnosis: "ANC 2nd Visit" },
  { id: 6, name: "Ravi Prasad",  age: 60, gender: "M", village: "Lakhimpur", risk_level: "EMERGENCY", diagnosis: "Chest Pain" },
  { id: 7, name: "Kavita Singh", age: 22, gender: "F", village: "Sitapur",   risk_level: "MEDIUM",    diagnosis: "Typhoid Suspect" },
  { id: 8, name: "Mohan Lal",    age: 38, gender: "M", village: "Rampur",    risk_level: "LOW",       diagnosis: "TB Screening" },
]

const MOCK_STATS = {
  disease_distribution: { "Malaria": 8, "Dengue": 5, "TB": 3, "Anaemia": 12, "Hypertension": 7, "Maternal": 6, "Dengue Fever": 4 },
  diagnoses_today: 4,
}

const MOCK_IMPACT = {
  impact_score: 847,
  badges: ["First diagnosis", "10 patients", "ASHA champion", "Disease detective"],
  summary: "Outstanding community health work",
}

const QUICK = [
  { label: "Start a voice diagnosis", sub: "Speak in Hindi or English", icon: Mic,        href: "/asha/diagnose" },
  { label: "Add a patient",           sub: "Register a new household", icon: Users,       href: "/asha/patients" },
  { label: "Disease map",             sub: "Cases around your villages", icon: Map,       href: "/asha/heatmap" },
  { label: "Today's tasks",           sub: "Visits and follow-ups",     icon: CheckSquare, href: "/asha/tasks" },
]

// ─── Card primitive ─────────────────────────────────────────────────────
function GlassCard({
  children,
  className = "",
  glow,
}: {
  children: React.ReactNode
  className?: string
  glow?: "red" | "yellow" | "emerald" | "blue"
}) {
  const glowMap = {
    red:     "ring-1 ring-red-200",
    yellow:  "",
    emerald: "",
    blue:    "",
  }
  return (
    <div
      className={`rounded-[24px] bg-white border border-line shadow-soft ${
        glow ? glowMap[glow] : ""
      } ${className}`}
    >
      {children}
    </div>
  )
}

// ─── Impact ring ──────────────────────────────────────────────────────────────
function ImpactRing({ score, max = 1000 }: { score: number; max?: number }) {
  const radius  = 54
  const circ    = 2 * Math.PI * radius
  const pct     = Math.min(score / max, 1)
  const dashArr = circ
  const dashOff = circ * (1 - pct)

  return (
    <svg width={140} height={140} className="block mx-auto -rotate-90">
      {/* Track */}
      <circle cx={70} cy={70} r={radius} fill="none" stroke="#EEF2F1" strokeWidth={10} />
      {/* Progress */}
      <circle
        cx={70} cy={70} r={radius}
        fill="none"
        stroke="url(#ringGrad)"
        strokeWidth={10}
        strokeLinecap="round"
        strokeDasharray={dashArr}
        strokeDashoffset={dashOff}
        style={{ transition: "stroke-dashoffset 1.6s cubic-bezier(0.22,1,0.36,1)" }}
      />
      <defs>
        <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor="#FB7A45" />
          <stop offset="100%" stopColor="#D9431A" />
        </linearGradient>
      </defs>
    </svg>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function AshaDashboard() {
  const navigate             = useNavigate()
  const { user }             = useStore()
  const [patients, setPatients] = useState<Patient[]>(() => {
    if (!isDemoMode()) return []
    const demo = demoGet<Patient[]>("asha_patients", [])
    return demo.length > 0 ? demo : MOCK_PATIENTS
  })
  const [stats,    setStats]    = useState<Record<string, unknown> | null>(() => (isDemoMode() ? (MOCK_STATS as Record<string, unknown>) : null))
  const [impact,   setImpact]   = useState<{ impact_score: number; badges: string[]; summary: string } | null>(() => (isDemoMode() ? MOCK_IMPACT : null))
  const [loading,  setLoading]  = useState(() => !isDemoMode())
  const [callLogs, setCallLogs] = useState<AshaCallLog[]>([])
  const [alerting, setAlerting] = useState<Record<number, boolean>>({})
  const [toast,    setToast]    = useState<string | null>(null)

  useOmnidimAshaWidget()
  const [callOpen, setCallOpen] = useState(false)

  useEffect(() => {
    // ── Demo mode: use registered patients from localStorage ─────────
    if (isDemoMode()) return   // demo data is loaded by the lazy initial state above

    // ── Real backend ─────────────────────────────────────────────────
    const uid = user?.id?.toString() ?? ""
    Promise.all([
      getMyPatients().catch(() => []),
      getAnalyticsStats(uid).catch(() => null),
      getDeepImpact(uid).catch(() => null),
    ]).then(([p, s, imp]) => {
      setPatients((p as Patient[]).length > 0 ? (p as Patient[]) : MOCK_PATIENTS)
      setStats((s ?? MOCK_STATS) as Record<string, unknown>)
      setImpact((imp ?? MOCK_IMPACT) as { impact_score: number; badges: string[]; summary: string })
    }).finally(() => setLoading(false))
  }, [user?.id])

  useEffect(() => {
    if (isDemoMode()) {
      // Demo mode: read from localStorage call log store
      const load = () => setCallLogs(demoCallLogs.getAll() as unknown as AshaCallLog[])
      load()
      return onSync(load)   // re-render whenever a new call is logged
    }
    getAshaCallLogs().catch(() => []).then(logs => setCallLogs(logs as AshaCallLog[]))
  }, [])

  const diseaseDistrib = stats?.disease_distribution
    ? Object.entries(stats.disease_distribution as Record<string, number>).map(([name, value]) => ({ name, value }))
    : []

  const highRisk    = patients.filter(p => ["HIGH", "EMERGENCY"].includes(p.risk_level ?? ""))
  const impactScore = impact?.impact_score ?? 0

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  const handleSendAlert = async (p: Patient) => {
    setAlerting(prev => ({ ...prev, [p.id]: true }))
    await triggerAlert({ name: p.name ?? "Patient", risk_level: p.risk_level ?? "HIGH", diagnosis: p.diagnosis, village: p.village })
    setAlerting(prev => ({ ...prev, [p.id]: false }))
    showToast(`Alert sent for ${p.name}`)
  }

  const handleSendSMS = async (p: Patient) => {
    if (!p.phone) { showToast("No phone number for this patient"); return }
    await sendSMS(p.phone, `Sahayak AI: ${p.name}, please see Dr. immediately for ${p.diagnosis ?? "health issue"}.`)
    showToast(`SMS sent to ${p.name}`)
  }

  const statCards = [
    { label: "My patients",     value: patients.length,                         icon: Users,         tone: "role" as const,    onClick: () => navigate("/asha/patients") },
    { label: "High risk",       value: highRisk.length,                         icon: AlertTriangle, tone: "risk" as const,    onClick: () => navigate("/asha/patients") },
    { label: "Diagnoses today", value: (stats?.diagnoses_today as number) ?? 0, icon: Mic,           tone: "neutral" as const, onClick: () => navigate("/asha/diagnose") },
    { label: "Impact score",    value: Math.round(impactScore),                 icon: Trophy,        tone: "neutral" as const },
  ]

  return (
    <div className="relative">
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">

        {/* Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key="toast"
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0,   scale: 1 }}
              exit={{   opacity: 0, y: -8,   scale: 0.96 }}
              className="fixed top-5 right-5 z-50 flex items-center gap-2.5 bg-white/95 backdrop-blur-xl border border-emerald-200 text-emerald-800 text-sm px-5 py-3 rounded-2xl shadow-lift"
            >
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-600 text-xs font-bold">✓</span>
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div variants={riseGroup} initial="hidden" animate="visible" className="space-y-6">

          {/* ── Header ──────────────────────────────────────────────────────── */}
          <PageHero
            eyebrow={<><Heart className="h-3.5 w-3.5" /> ASHA worker · <span lang="hi" className="font-devanagari">आशा</span></>}
            title="Namaste,"
            highlight={user?.name?.split(" ")[0] ?? "ASHA"}
            sub={<><Clock className="h-3.5 w-3.5" />{formatDate(new Date())}<span className="text-ink-4">·</span>{highRisk.length > 0 ? `${highRisk.length} patients need you first today` : "Everyone on your list is stable"}</>}
            actions={
              <button
                onClick={() => { setCallOpen(true); openOmnidimWidget() }}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong bg-white px-4 text-[14px] font-semibold text-ink shadow-soft transition-colors hover:bg-surface-2"
              >
                <Phone className="h-4 w-4 text-role-600" />
                AI call
                {callOpen && <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">LIVE</span>}
              </button>
            }
          />

          {/* ── Stats ───────────────────────────────────────────────────────── */}
          <motion.div variants={riseGroup} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[158px] rounded-[22px] bg-surface-2" />
                ))
              : statCards.map((s) => (
                  <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon} tone={s.tone} onClick={s.onClick} />
                ))}
          </motion.div>

          {/* ── Quick Actions ────────────────────────────────────────────────── */}
          <motion.div variants={riseGroup} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK.map((q, i) => (
              <ActionTile key={q.href} label={q.label} sub={q.sub} icon={q.icon} primary={i === 0} onClick={() => navigate(q.href)} />
            ))}
          </motion.div>

          {/* ── Charts + Impact ──────────────────────────────────────────────── */}
          <div className="grid lg:grid-cols-3 gap-4">

            {/* Disease distribution */}
            <motion.div variants={rise} className="lg:col-span-2">
              <GlassCard className="p-6 h-full">
                <p className="text-sm font-semibold text-ink mb-5 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-role-500" />
                  Cases by condition
                  
                </p>
                {diseaseDistrib.length > 0 ? (
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="shrink-0">
                      <ResponsiveContainer width={170} height={170}>
                        <PieChart>
                          <Pie
                            data={diseaseDistrib}
                            cx="50%" cy="50%"
                            innerRadius={48} outerRadius={74}
                            dataKey="value"
                            paddingAngle={4}
                            strokeWidth={0}
                          >
                            {diseaseDistrib.map((_, i) => (
                              <Cell
                                key={i}
                                fill={COLORS[i % COLORS.length]}
                                />
                            ))}
                          </Pie>
                          <Tooltip {...CHART_TOOLTIP} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex-1 w-full space-y-2.5">
                      {diseaseDistrib.slice(0, 6).map((d, i) => {
                        const total = diseaseDistrib.reduce((s, x) => s + x.value, 0)
                        const pct   = total > 0 ? Math.round((d.value / total) * 100) : 0
                        return (
                          <div key={d.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="flex items-center gap-2 text-ink-2">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ background: COLORS[i % COLORS.length] }}
                                />
                                {d.name}
                              </span>
                              <span className="num font-semibold text-ink">{d.value}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-700"
                                style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="h-44 flex flex-col items-center justify-center gap-2 text-ink-4">
                    <ClipboardList className="w-8 h-8" />
                    <p className="text-sm">No diagnosis data yet</p>
                  </div>
                )}
              </GlassCard>
            </motion.div>

            {/* Impact Score */}
            <motion.div variants={rise}>
              <GlassCard className="p-6 h-full" glow="yellow">
                <p className="text-sm font-semibold text-ink mb-1 flex items-center gap-2">
                  <Star className="w-4 h-4 text-role-600" />
                  Impact score
                </p>
                <p className="text-xs text-ink-3 mb-4">Community health points</p>

                {/* SVG ring */}
                <div className="relative flex items-center justify-center mb-2">
                  <ImpactRing score={impactScore} />
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="font-display text-[34px] font-semibold tracking-[-0.03em] text-ink leading-none">
                      <CountUp to={Math.round(impactScore)} />
                    </p>
                    <p className="text-[10px] text-ink-3 mt-1">/ 1000</p>
                  </div>
                </div>

                {/* Level progress */}
                <div className="mt-3 mb-4">
                  <div className="flex justify-between text-[10px] text-ink-3 mb-1.5">
                    <span>Next level</span>
                    <span>{Math.round(impactScore % 100)}/100 pts</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: "linear-gradient(90deg, #FB7A45, #D9431A)" }}
                      initial={{ width: 0 }}
                      animate={{ width: `${impactScore % 100}%` }}
                      transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                </div>

                {/* Badges */}
                <div>
                  <p className="eyebrow mb-2">Badges</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(impact?.badges?.length
                      ? impact.badges
                      : ["First diagnosis", "10 patients", "ASHA champion"]
                    ).map((b) => (
                      <span
                        key={b}
                        className="text-[11px] font-semibold bg-role-50 text-role-700 ring-1 ring-inset ring-role-200 px-2.5 py-1 rounded-full whitespace-nowrap"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          </div>

          {/* ── High-Risk Patients ───────────────────────────────────────────── */}
          {highRisk.length > 0 && (
            <motion.div variants={rise}>
              <GlassCard glow="red" className="overflow-hidden">
                {/* Card header */}
                <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-red-500/10">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-red-500/15 flex items-center justify-center">
                      <Zap className="w-4 h-4 text-red-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink">Needs attention first</p>
                      <p className="text-xs text-red-700">{highRisk.length} patients at high risk</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-red-500/25 text-red-600 hover:bg-red-500/10 hover:border-red-500/40 gap-1.5 text-xs h-8 rounded-xl"
                    onClick={() => highRisk.forEach(p => handleSendAlert(p))}
                  >
                    <Bell className="w-3 h-3" /> Alert all
                  </Button>
                </div>

                {/* Patient rows */}
                <div className="p-4 space-y-2.5">
                  {highRisk.slice(0, 4).map((p, idx) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.07, duration: 0.4 }}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 p-3.5 rounded-xl bg-red-500/[0.05] border border-red-500/[0.12] hover:bg-red-500/[0.09] transition-colors"
                      style={{
                        borderLeft: "3px solid rgba(239,68,68,0.5)",
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Avatar */}
                        <div className="w-9 h-9 rounded-full bg-red-50 flex items-center justify-center shrink-0 text-sm font-bold text-red-700">
                          {p.name?.charAt(0) ?? "?"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">{p.name}</p>
                          <p className="text-xs text-ink-3 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-2.5 h-2.5 shrink-0" />
                            {p.age}y · {p.village ?? "—"} · {p.diagnosis ?? "—"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <RiskBadge level={p.risk_level ?? "HIGH"} size="sm" />
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-cobalt-600 hover:bg-cobalt-50 gap-1 rounded-lg"
                          onClick={() => handleSendSMS(p)}
                        >
                          <Send className="w-3 h-3" /> SMS
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-red-600 hover:bg-red-500/10 gap-1 rounded-lg disabled:opacity-40"
                          onClick={() => handleSendAlert(p)}
                          disabled={alerting[p.id]}
                        >
                          <Bell className="w-3 h-3" />
                          {alerting[p.id] ? "..." : "Alert"}
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs rounded-lg bg-role-600 text-white hover:bg-role-700"
                          onClick={() => navigate("/asha/diagnose")}
                        >
                          Diagnose
                        </Button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </GlassCard>
            </motion.div>
          )}

          {/* ── Health Call Logs ─────────────────────────────────────────────── */}
          <motion.div variants={rise}>
            <GlassCard glow="emerald">
              {/* Header */}
              <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-line">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                    <UserCheck className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">Health call activity</p>
                    <p className="text-xs text-ink-3">{callLogs.length} call{callLogs.length !== 1 ? "s" : ""} logged</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-3 text-xs text-ink-3 hover:text-ink gap-1.5 rounded-xl"
                  onClick={() => navigate("/asha/patients")}
                >
                  Call a patient
                </Button>
              </div>

              <div className="p-4">
                {callLogs.length === 0 ? (
                  <div className="py-12 flex flex-col items-center gap-3 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/15 flex items-center justify-center">
                      <Heart className="w-7 h-7 text-emerald-500/40" />
                    </div>
                    <p className="text-sm font-medium text-ink-3">No health calls yet</p>
                    <p className="text-xs text-ink-4 max-w-xs leading-relaxed">
                      When you call a patient via AI, or a patient calls the health line, their updates appear here.
                    </p>
                    <Button
                      size="sm"
                      className="mt-2 gap-1.5 text-xs rounded-xl"
                      
                      onClick={() => navigate("/asha/patients")}
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Go to patients
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {callLogs.slice(0, 8).map((log, idx) => {
                      const isInbound = log.direction === "inbound"
                      const isUrgent  = log.urgency === "urgent" || log.visit_requested

                      const typeIcons: Record<string, typeof Heart> = {
                        health_check:  Heart,
                        followup:      ClipboardList,
                        reminder:      Clock,
                        visit_request: MapPin,
                      }
                      const TypeIcon  = typeIcons[log.call_type] ?? Heart
                      const typeLabel: Record<string, string> = {
                        health_check:  "Health Check",
                        followup:      "Follow-up",
                        reminder:      "Reminder",
                        visit_request: "Visit Request",
                        emergency:     "Emergency",
                      }

                      return (
                        <motion.div
                          key={log.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.05 }}
                          className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors ${
                            isUrgent
                              ? "bg-amber-500/[0.07] border-amber-500/20"
                              : "bg-surface-2/60 border-line hover:bg-surface-2"
                          }`}
                        >
                          {/* Direction icon */}
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              isInbound
                                ? "bg-cobalt-50 text-cobalt-600"
                                : "bg-emerald-500/15 text-emerald-600"
                            }`}
                          >
                            {isInbound
                              ? <PhoneIncoming  className="w-4 h-4" />
                              : <PhoneOutgoing  className="w-4 h-4" />
                            }
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-semibold text-ink truncate">
                                {log.patient_name || log.patient_phone}
                              </p>
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                  log.call_type === "emergency"
                                    ? "bg-red-500/15 text-red-600"
                                    : "bg-surface-3 text-ink-3"
                                }`}
                              >
                                <TypeIcon className="w-2.5 h-2.5" />
                                {typeLabel[log.call_type] ?? log.call_type}
                              </span>
                              {log.visit_requested && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/20">
                                  VISIT REQUEST
                                </span>
                              )}
                            </div>

                            {(log.health_update || log.symptoms) && (
                              <p className="text-xs text-ink-3 mt-0.5 line-clamp-2">
                                {log.health_update || log.symptoms}
                              </p>
                            )}

                            <p className="text-[10px] text-ink-4 mt-1 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {log.created_at ? formatDate(log.created_at) : "—"}
                              <span className="text-ink-4">·</span>
                              {isInbound ? "Patient called in" : "You called out"}
                            </p>
                          </div>
                        </motion.div>
                      )
                    })}

                    {callLogs.length > 8 && (
                      <p className="text-xs text-ink-4 text-center pt-2">
                        + {callLogs.length - 8} more entries
                      </p>
                    )}
                  </div>
                )}
              </div>
            </GlassCard>
          </motion.div>

        </motion.div>
      </div>
    </div>
  )
}
