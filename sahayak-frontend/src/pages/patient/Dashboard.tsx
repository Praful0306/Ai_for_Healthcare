import type { LucideIcon } from "lucide-react"
import { useEffect, useState, useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { motion } from "framer-motion"
import {
  Mic, Upload, FileText, Share2, Activity, Heart,
  Thermometer, Droplets, TrendingUp, TrendingDown,
  Minus, ChevronRight, Zap, Shield, Clock, Phone,
  Calendar, PhoneCall, Volume2, UserCheck, MapPin,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useStore } from "@/store/useStore"
import {
  getPatientProfile, getReports, resolvePatientId,
  getPatientAppointments, getAshaContact,
  type Patient, type MedicalReport, type PatientAppointment, type AshaContact,
} from "@/lib/api"
import { isDemoMode, demoGet, demoAppointments, demoHealthRecords, onSync, type DemoHealthRecord } from "@/lib/demoStore"
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts"
import { PageHero, ActionTile, Panel, CountUp } from "@/components/dashboard/kit"
import { rise, riseGroup } from "@/lib/variants"
import { CHART_COLORS, CHART_TOOLTIP, CHART_AXIS, CHART_GRID, PALETTE } from "@/lib/theme"
import { formatDate } from "@/lib/utils"
import VoiceBookingSession from "./VoiceBookingSession"

/* ── Omnidim widget loader ────────────────────────────────────────────────────
   Set VITE_OMNIDIM_WIDGET_SRC in .env.local to the script src URL from your
   Omnidim dashboard → Agent → Deploy → Web Bot Widget → copy the `src="..."`
   value from the generated <script> tag.
   Example: VITE_OMNIDIM_WIDGET_SRC=https://app.omnidim.io/widget/loader.js?key=abc123
─────────────────────────────────────────────────────────────────────────────── */
function useOmnidimWidget() {
  // Just loads the small floating corner widget — buttons use VoiceBookingSession instead
  useEffect(() => {
    const widgetSrc = import.meta.env.VITE_OMNIDIM_WIDGET_SRC as string | undefined
    if (!widgetSrc) return
    if (document.getElementById("omnidim-widget-script")) return
    const script = document.createElement("script")
    script.id  = "omnidim-widget-script"
    script.src = widgetSrc
    // Agent 149053 = Sahayak Appointment Booking Agent (inbound patient widget)
    const apptAgentId = (import.meta.env.VITE_OMNIDIM_APPT_AGENT_ID as string) || "149053"
    script.setAttribute("data-agent-id", apptAgentId)
    script.async = true
    document.body.appendChild(script)
    return () => { try { document.body.removeChild(script) } catch { /**/ } }
  }, [])
}

/* ── helpers ──────────────────────────────────────────────────────────────── */
function greet() {
  const h = new Date().getHours()
  if (h < 12) return "Good morning"
  if (h < 17) return "Good afternoon"
  return "Good evening"
}

function Trend({ cur, prev }: { cur?: number | null; prev?: number | null }) {
  if (!cur || !prev || cur === prev) return <Minus className="h-3.5 w-3.5 text-ink-4" aria-label="No change" />
  return cur > prev
    ? <TrendingUp className="h-3.5 w-3.5 text-red-600" aria-label="Up since last report" />
    : <TrendingDown className="h-3.5 w-3.5 text-emerald-600" aria-label="Down since last report" />
}

/* Health score gauge. Colour follows the score band, not decoration. */
function HealthRing({ score }: { score: number }) {
  const r = 46, circ = 2 * Math.PI * r
  const fill = circ - (Math.max(0, Math.min(100, score)) / 100) * circ
  const color = score >= 75 ? PALETTE.risk.LOW : score >= 50 ? PALETTE.risk.MEDIUM : PALETTE.risk.EMERGENCY
  return (
    <div className="relative h-[112px] w-[112px] shrink-0">
      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
        <circle cx={56} cy={56} r={r} fill="none" stroke="#EEF2F1" strokeWidth={9} />
        <circle cx={56} cy={56} r={r} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={fill}
          style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(0.16,1,0.3,1)" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink"><CountUp to={score} /></span>
        <span className="mt-1 text-[10.5px] font-medium text-ink-3">health score</span>
      </div>
    </div>
  )
}

function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null
  const max = Math.max(...values), min = Math.min(...values)
  const h = 28, w = 84
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / (max - min + 0.001)) * (h - 4) - 2}`).join(" ")
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function fmtSlot(slot: string) {
  try {
    const [h, m] = slot.split(":").map(Number)
    const ap  = h >= 12 ? "PM" : "AM"
    const h12 = h > 12 ? h - 12 : h === 0 ? 12 : h
    return `${h12}:${m.toString().padStart(2, "0")} ${ap}`
  } catch { return slot }
}

const RISK_PILL: Record<string, string> = {
  LOW: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  MEDIUM: "bg-amber-50 text-amber-800 ring-amber-200",
  HIGH: "bg-saffron-50 text-saffron-700 ring-saffron-200",
  CRITICAL: "bg-red-50 text-red-700 ring-red-200",
  EMERGENCY: "bg-red-50 text-red-700 ring-red-200",
  UNKNOWN: "bg-surface-2 text-ink-3 ring-line",
}
const RISK_DOT: Record<string, string> = {
  LOW: "bg-emerald-500", MEDIUM: "bg-amber-500", HIGH: "bg-saffron-500", CRITICAL: "bg-red-600", EMERGENCY: "bg-red-600", UNKNOWN: "bg-ink-4",
}
function RiskPill({ level }: { level: string }) {
  const l = (level ?? "UNKNOWN").toUpperCase()
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${RISK_PILL[l] ?? RISK_PILL.UNKNOWN}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${RISK_DOT[l] ?? RISK_DOT.UNKNOWN}`} />
      {l === "UNKNOWN" ? "Not assessed" : `${l.charAt(0)}${l.slice(1).toLowerCase()} risk`}
    </span>
  )
}

/* Three numbered steps used by both calling panels. */
function Steps({ items }: { items: { label: string; desc: string; icon: LucideIcon }[] }) {
  return (
    <ol className="grid grid-cols-3 gap-2">
      {items.map(({ label, desc, icon: Icon }, i) => (
        <li key={label} className="rounded-2xl border border-line bg-surface-2/60 p-3">
          <div className="flex items-center gap-2">
            <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-semibold text-role-700 ring-1 ring-line">{i + 1}</span>
            <Icon className="h-3.5 w-3.5 text-ink-3" />
          </div>
          <p className="mt-2.5 text-[12.5px] font-semibold leading-tight text-ink">{label}</p>
          <p className="mt-0.5 text-[11.5px] leading-snug text-ink-3">{desc}</p>
        </li>
      ))}
    </ol>
  )
}

/* ── main ─────────────────────────────────────────────────────────────────── */
export default function PatientDashboard() {
  const navigate = useNavigate()
  const { user }  = useStore()
  const [profile,      setProfile]      = useState<Patient | null>(null)
  const [reports,      setReports]      = useState<MedicalReport[]>([])
  const [appts,        setAppts]        = useState<PatientAppointment[]>([])
  const [ashaContact,  setAshaContact]  = useState<AshaContact | null>(null)
  const [loading,      setLoading]      = useState(true)
  const [demoRecords,  setDemoRecords]  = useState<DemoHealthRecord[]>([])

  // Load small floating Omnidim corner widget
  useOmnidimWidget()

  // Voice booking modal — opened by all Doctor-call buttons on this page
  const [showVoiceModal, setShowVoiceModal] = useState(false)
  const openVoiceBooking = useCallback(() => setShowVoiceModal(true), [])

  const fetchAll = useCallback(() => {
    if (!user) { setLoading(false); return }
    setLoading(true)

    // ── Demo mode: load from localStorage ──────────────────────────
    if (isDemoMode()) {
      // Convert demoAppointments to PatientAppointment shape
      const demoAppts: PatientAppointment[] = demoAppointments.getAll().map(a => {
        const [date, time] = a.preferred_time.split(" ")
        const todayStr = new Date().toISOString().slice(0, 10)
        return {
          id:        parseInt(a.id),
          date:      date ?? todayStr,
          time:      time ?? "10:00",
          doctor_id: a.doctor_id ?? 1,
          reason:    a.reason || "General consultation",
          status:    a.status,
          is_today:  (date ?? todayStr) === todayStr,
        } as PatientAppointment
      })
      setAppts(demoAppts)

      // Load seeded demo reports so vitals / charts / health score render
      const demoReports: MedicalReport[] = demoGet<MedicalReport[]>("patient_reports", []).map((r) => ({
        id: r.id,
        created_at:   r.created_at,
        risk_level:   r.risk_level,
        heart_rate:   r.heart_rate,
        spo2:         r.spo2,
        temperature:  r.temperature,
        bp_systolic:  r.bp_systolic,
        bp_diastolic: r.bp_diastolic,
        diagnosis:    r.diagnosis,
        health_score: r.health_score,
      } as MedicalReport))
      setReports(demoReports)
      setProfile({ health_score: demoReports[0]?.health_score ?? 72, risk_level: demoReports[0]?.risk_level ?? "MEDIUM" } as Patient)
      setAshaContact(null)
      setLoading(false)
      return
    }

    // ── Real backend ────────────────────────────────────────────────
    resolvePatientId(user).then(pid =>
      Promise.all([
        getPatientProfile(pid).catch(() => null),
        getReports(pid).catch(() => []),
        getPatientAppointments(pid).catch(() => []),
        getAshaContact().catch(() => null),
      ])
    ).then(([p, r, a, asha]) => {
      setProfile(p)
      setReports(r as MedicalReport[])
      setAppts(a as PatientAppointment[])
      setAshaContact(asha as AshaContact | null)
    }).finally(() => setLoading(false))
  }, [user])

  useEffect(() => { void Promise.resolve().then(fetchAll) }, [fetchAll])

  // Demo mode: load health records and subscribe to live updates
  useEffect(() => {
    if (!isDemoMode()) return
    const load = () => setDemoRecords(demoHealthRecords.getAll())
    load()
    return onSync(load)
  }, [])

  // Refetch whenever user navigates back after saving a report
  useEffect(() => {
    const onFocus = () => {
      const saved = sessionStorage.getItem("sahayak_report_saved")
      if (saved) {
        sessionStorage.removeItem("sahayak_report_saved")
        fetchAll()
      }
    }
    window.addEventListener("focus", onFocus)
    // Also check on mount (same-tab navigation)
    onFocus()
    return () => window.removeEventListener("focus", onFocus)
  }, [fetchAll])

  const latest  = reports[0]
  const prev    = reports[1]
  const score   = profile?.health_score ?? (reports.length ? 68 : 0)
  const risk    = latest?.risk_level ?? profile?.risk_level ?? "UNKNOWN"
  const isEmpty = !loading && reports.length === 0

  // Chart data
  const chartData = [...reports].reverse().slice(-8).map((r) => ({
    date: r.created_at ? formatDate(r.created_at).slice(0, 6) : "",
    HR:   r.heart_rate ?? null,
    SpO2: r.spo2 ?? null,
    BP:   r.bp_systolic ?? null,
  }))

  /* ── VITALS ── colours are fixed per measure so the same line means the same thing everywhere */
  const vitals = [
    {
      label: "Heart rate", unit: "bpm", icon: Heart, color: CHART_COLORS[1],
      val: latest?.heart_rate, prev: prev?.heart_rate, normal: [60, 100],
      spark: reports.slice(0,6).map(r=>r.heart_rate).filter(Boolean) as number[],
    },
    {
      label: "Blood oxygen", unit: "%", icon: Activity, color: CHART_COLORS[0],
      val: latest?.spo2, prev: prev?.spo2, normal: [95, 100],
      spark: reports.slice(0,6).map(r=>r.spo2).filter(Boolean) as number[],
    },
    {
      label: "Temperature", unit: "°C", icon: Thermometer, color: CHART_COLORS[3],
      val: latest?.temperature, prev: prev?.temperature, normal: [36.1, 37.2],
      spark: reports.slice(0,6).map(r=>r.temperature).filter(Boolean) as number[],
    },
    {
      label: "Blood pressure", unit: "mmHg", icon: Droplets, color: CHART_COLORS[2],
      val: latest?.bp_systolic ? `${latest.bp_systolic}/${latest.bp_diastolic ?? "—"}` : null,
      prev: prev?.bp_systolic, normal: [90, 120],
      spark: reports.slice(0,6).map(r=>r.bp_systolic).filter(Boolean) as number[],
      isString: true,
    },
  ]

  const actions: { label: string; sub: string; icon: LucideIcon; href?: string; action?: () => void }[] = [
    { label: "Check symptoms",  sub: "Speak or type",       icon: Mic,      href: "/patient/diagnose" },
    { label: "Upload a report", sub: "PDF or photo",        icon: Upload,   href: "/patient/upload" },
    { label: "My reports",      sub: "Every record",        icon: FileText, href: "/patient/reports" },
    { label: "Share with doctor", sub: "One-time code",     icon: Share2,   href: "/patient/access" },
    { label: "Book a doctor",   sub: "By voice",            icon: Phone,    action: openVoiceBooking },
    { label: "Call my ASHA",    sub: "Health guidance",     icon: Heart,    href: "/patient/call" },
  ]

  const firstName = user?.name?.split(" ")[0] ?? "there"

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
     <motion.div variants={riseGroup} initial="hidden" animate="visible" className="space-y-6">

      {/* ── HERO ── */}
      <PageHero
        eyebrow={<><UserCheck className="h-3.5 w-3.5" /> Patient · <span lang="hi" className="font-devanagari">मरीज़</span></>}
        title={`${greet()},`}
        highlight={firstName}
        sub={isEmpty
          ? <>Upload your first report to start tracking your health.</>
          : <><FileText className="h-3.5 w-3.5" />{reports.length} report{reports.length !== 1 ? "s" : ""} on file<span className="text-ink-4">·</span>Last checkup {latest?.created_at ? formatDate(latest.created_at) : "—"}</>}
        actions={!loading && !isEmpty ? <HealthRing score={score} /> : undefined}
      >
        {!loading && !isEmpty && (
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <RiskPill level={risk} />
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
              <div className="flex items-baseline gap-2"><dt className="text-ink-3">Reports</dt><dd className="num font-semibold text-ink"><CountUp to={reports.length} /></dd></div>
              <div className="flex items-baseline gap-2"><dt className="text-ink-3">Appointments</dt><dd className="num font-semibold text-ink"><CountUp to={appts.length} /></dd></div>
              {demoRecords.length > 0 && <div className="flex items-baseline gap-2"><dt className="text-ink-3">ASHA calls</dt><dd className="num font-semibold text-ink"><CountUp to={demoRecords.length} /></dd></div>}
            </dl>
          </div>
        )}
      </PageHero>

      {/* ── QUICK ACTIONS ── */}
      <motion.div variants={riseGroup} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {actions.map((a, i) => (
          <ActionTile key={a.label} label={a.label} sub={a.sub} icon={a.icon} primary={i === 0}
            onClick={() => (a.action ? a.action() : navigate(a.href!))} />
        ))}
      </motion.div>

      {/* ── VITALS ── */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-[22px] bg-surface-2" />)}
        </div>
      ) : isEmpty ? null : (
        <motion.div variants={riseGroup} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {vitals.map((v) => {
            const Icon = v.icon
            const isAbnormal = !v.isString && typeof v.val === "number" && (v.val < v.normal[0] || v.val > v.normal[1])
            return (
              <motion.div key={v.label} variants={rise}
                className={`relative overflow-hidden rounded-[22px] border bg-white p-5 shadow-soft ${isAbnormal ? "border-red-200" : "border-line"}`}>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${v.color}14`, color: v.color }}>
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <Trend cur={typeof v.prev === "number" ? (v.val as number) : undefined} prev={v.prev} />
                </div>
                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className={`font-display text-[30px] font-semibold leading-none tracking-[-0.03em] ${isAbnormal ? "text-red-700" : "text-ink"}`}>{v.val ?? "—"}</span>
                  <span className="text-[12px] text-ink-3">{v.unit}</span>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <p className="text-[13px] font-medium text-ink-3">{v.label}</p>
                  {v.spark.length > 1 && <Spark values={[...v.spark].reverse()} color={isAbnormal ? PALETTE.risk.EMERGENCY : v.color} />}
                </div>
                {isAbnormal && (
                  <span className="absolute right-4 top-4 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">Outside normal</span>
                )}
              </motion.div>
            )
          })}
        </motion.div>
      )}

      {/* ── TREND + VOICE BOOKING ── */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Vitals over time" sub="Heart rate · oxygen · systolic pressure" icon={TrendingUp}
          action={reports.length > 0 ? <button onClick={() => navigate("/patient/reports")} className="inline-flex items-center gap-1 text-[13px] font-semibold text-role-700 hover:underline">All reports <ChevronRight className="h-3.5 w-3.5" /></button> : undefined}>
          {loading
            ? <Skeleton className="h-52 rounded-xl bg-surface-2" />
            : chartData.length >= 2 ? (
              <>
                <div className="mb-3 flex flex-wrap gap-4 text-[12px] text-ink-3">
                  {[["Heart rate", CHART_COLORS[1]], ["SpO₂", CHART_COLORS[0]], ["BP systolic", CHART_COLORS[2]]].map(([l, c]) => (
                    <span key={l} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>
                  ))}
                </div>
                <ResponsiveContainer width="100%" height={210}>
                  <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                    <defs>
                      {[["hr", CHART_COLORS[1]], ["sp", CHART_COLORS[0]], ["bp", CHART_COLORS[2]]].map(([id, c]) => (
                        <linearGradient key={id} id={`g_${id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={c} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={c} stopOpacity={0} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid {...CHART_GRID} />
                    <XAxis dataKey="date" {...CHART_AXIS} />
                    <YAxis {...CHART_AXIS} />
                    <Tooltip {...CHART_TOOLTIP} />
                    <Area type="monotone" dataKey="HR"   stroke={CHART_COLORS[1]} fill="url(#g_hr)" strokeWidth={2.25} dot={false} name="Heart rate" />
                    <Area type="monotone" dataKey="SpO2" stroke={CHART_COLORS[0]} fill="url(#g_sp)" strokeWidth={2.25} dot={false} name="SpO₂" />
                    <Area type="monotone" dataKey="BP"   stroke={CHART_COLORS[2]} fill="url(#g_bp)" strokeWidth={2.25} dot={false} name="BP systolic" />
                  </AreaChart>
                </ResponsiveContainer>
              </>
            ) : (
              <div className="flex h-52 flex-col items-center justify-center gap-3 text-center">
                <TrendingUp className="h-9 w-9 text-ink-4" />
                <p className="text-sm text-ink-3">Upload at least two reports to see a trend.</p>
                <Button size="sm" className="bg-role-600 text-white hover:bg-role-700" onClick={() => navigate("/patient/upload")}>Upload a report</Button>
              </div>
            )}
        </Panel>

        <Panel title="Book a doctor by voice" sub="Our AI agent takes your details" icon={PhoneCall} bodyClassName="flex flex-col gap-5 p-6">
          <Steps items={[
            { label: "Call", desc: "Answers any time", icon: Phone },
            { label: "Talk", desc: "Name, age, problem", icon: Volume2 },
            { label: "Get an ID", desc: "Show at reception", icon: Shield },
          ]} />
          <div className="mt-auto space-y-2.5">
            <button onClick={openVoiceBooking}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-role-600 text-[14px] font-semibold text-white shadow-[0_12px_24px_-14px_rgb(var(--role-600)/0.9)] transition-colors hover:bg-role-700">
              <PhoneCall className="h-4 w-4" /> Start voice booking
            </button>
            <p className="text-center text-[11.5px] text-ink-3">English, Hindi and Kannada</p>
          </div>
        </Panel>
      </div>

      {/* ── ASHA + APPOINTMENTS ── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Talk to your ASHA worker" icon={UserCheck} tone="saffron"
          sub={ashaContact?.found ? `${ashaContact.name}${ashaContact.village ? ` · ${ashaContact.village}` : ""}` : "The AI line passes your update to her"}
          bodyClassName="flex flex-col gap-5 p-6">
          {ashaContact?.found && (
            <div className="flex items-center gap-3 rounded-2xl border border-saffron-100 bg-saffron-50/60 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-saffron-600 ring-1 ring-saffron-200"><UserCheck className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{ashaContact.name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-3"><MapPin className="h-3 w-3" />{[ashaContact.village, ashaContact.district].filter(Boolean).join(", ") || "Your area"}</p>
              </div>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-saffron-700 ring-1 ring-saffron-200">Linked</span>
            </div>
          )}
          <Steps items={[
            { label: "Call the line", desc: "Answers straight away", icon: Phone },
            { label: "Say how you feel", desc: "In your language", icon: Volume2 },
            { label: "ASHA is told", desc: "Saved to your record", icon: UserCheck },
          ]} />
          <button onClick={() => navigate("/patient/call")}
            className="mt-auto flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-white text-[14px] font-semibold text-ink transition-colors hover:bg-surface-2">
            <Phone className="h-4 w-4 text-saffron-600" /> Call the ASHA health line
          </button>
        </Panel>

        <Panel title="Upcoming appointments" icon={Calendar} sub={appts.length ? `${appts.length} scheduled` : "Nothing booked yet"}
          action={<button onClick={openVoiceBooking} className="inline-flex items-center gap-1 text-[13px] font-semibold text-role-700 hover:underline">Book <ChevronRight className="h-3.5 w-3.5" /></button>}
          bodyClassName="p-3">
          {appts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <Calendar className="h-8 w-8 text-ink-4" />
              <p className="text-sm text-ink-3">Book a visit by voice and it shows up here.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {appts.slice(0, 5).map((a) => (
                <li key={a.id} className="flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-surface-2/70">
                  <div className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl ${a.is_today ? "bg-role-600 text-white" : "bg-surface-2 text-ink-2"}`}>
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{a.reason}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3"><Clock className="h-3 w-3" />{a.is_today ? "Today" : formatDate(a.date)} · {fmtSlot(a.time)}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ring-1 ring-inset ${a.is_today ? "bg-role-50 text-role-700 ring-role-200" : "bg-surface-2 text-ink-2 ring-line"}`}>
                    {a.is_today ? "Today" : a.status.charAt(0).toUpperCase() + a.status.slice(1)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ── HEALTH CALL RECORDS (demo mode) ── */}
      {isDemoMode() && demoRecords.length > 0 && (
        <Panel title="Health call records" icon={PhoneCall} tone="saffron" bodyClassName="p-3"
          sub={`${demoRecords.length} record${demoRecords.length !== 1 ? "s" : ""} from ASHA calls`}>
          <ul className="divide-y divide-line">
            {demoRecords.slice(0, 5).map((rec) => (
              <li key={rec.id} className="flex items-start gap-3 px-3 py-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron-50 text-saffron-600"><PhoneCall className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{rec.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-3">{rec.summary}</p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-4"><Clock className="h-3 w-3" />{rec.created_at ? formatDate(rec.created_at) : "—"}</p>
                </div>
                <RiskPill level={rec.risk_level} />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* ── LAB VALUES ── */}
      {!isEmpty && !loading && (latest?.hemoglobin || latest?.blood_sugar_fasting || latest?.creatinine) && (
        <Panel title="Latest lab values" sub="From your most recent report" icon={Activity}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[
              { label: "Haemoglobin",   val: latest.hemoglobin,          unit: "g/dL",  normal: [12, 17] },
              { label: "Fasting sugar", val: latest.blood_sugar_fasting, unit: "mg/dL", normal: [70, 99] },
              { label: "Creatinine",    val: latest.creatinine,          unit: "mg/dL", normal: [0.6, 1.2] },
              { label: "Weight",        val: latest.weight_kg,           unit: "kg",    normal: [40, 100] },
            ].filter(x => x.val != null).map(({ label, val, unit, normal }) => {
              const num = Number(val)
              const pct = Math.min(100, Math.max(4, ((num - normal[0]) / (normal[1] - normal[0])) * 100))
              const ok  = num >= normal[0] && num <= normal[1]
              return (
                <div key={label} className={`rounded-2xl border p-4 ${ok ? "border-line bg-surface-2/50" : "border-red-200 bg-red-50/50"}`}>
                  <p className="text-[12px] font-medium text-ink-3">{label}</p>
                  <p className={`mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] ${ok ? "text-ink" : "text-red-700"}`}>
                    {val} <span className="font-sans text-xs font-normal text-ink-3">{unit}</span>
                  </p>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                    <div className={`h-full rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1.5 text-[11px] text-ink-3">Normal {normal[0]}–{normal[1]}</p>
                </div>
              )
            })}
          </div>
        </Panel>
      )}

      {/* ── RECENT REPORTS ── */}
      {!loading && reports.length > 0 && (
        <Panel title="Recent reports" sub={`${reports.length} in total`} icon={FileText} bodyClassName="p-3"
          action={<button onClick={() => navigate("/patient/reports")} className="inline-flex items-center gap-1 text-[13px] font-semibold text-role-700 hover:underline">View all <ChevronRight className="h-3.5 w-3.5" /></button>}>
          <ul className="divide-y divide-line">
            {reports.slice(0, 4).map((r) => (
              <li key={r.id}>
                <button onClick={() => navigate("/patient/reports")} className="group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-surface-2/70">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-role-50 text-role-600"><FileText className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{r.diagnosis ?? "Medical report"}</p>
                    <p className="mt-0.5 text-xs text-ink-3">{r.created_at ? formatDate(r.created_at) : "—"}</p>
                  </div>
                  <RiskPill level={r.risk_level ?? "UNKNOWN"} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* ── EMPTY STATE (new user) ── */}
      {isEmpty && (
        <motion.section variants={rise} className="relative overflow-hidden rounded-[28px] border border-dashed border-role-300 bg-white p-8 text-center sm:p-12">
          <div className="pointer-events-none absolute left-1/2 top-0 h-40 w-80 -translate-x-1/2 rounded-full bg-role-100 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-role-600 text-white shadow-[0_14px_30px_-14px_rgb(var(--role-600)/0.9)]"><Zap className="h-7 w-7" /></span>
            <h3 className="mt-5 font-display text-[26px] font-semibold tracking-[-0.02em] text-ink">Start your health record</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-3">Upload a lab report or describe how you feel. Sahayak explains the result and keeps track over time.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button className="gap-2 bg-role-600 font-semibold text-white hover:bg-role-700" onClick={() => navigate("/patient/upload")}><Upload className="h-4 w-4" /> Upload a report</Button>
              <Button variant="outline" className="gap-2 border-line-strong bg-white text-ink" onClick={() => navigate("/patient/diagnose")}><Mic className="h-4 w-4" /> Check symptoms</Button>
            </div>
            <div className="mt-9 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
              {[
                { icon: Shield,   title: "Yours to share", desc: "Only a doctor you give a code to can open it" },
                { icon: Activity, title: "Track vitals",   desc: "BP, sugar and haemoglobin over time" },
                { icon: Clock,    title: "Works offline",  desc: "Saved on your phone, synced later" },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="rounded-2xl border border-line bg-surface-2/50 p-4">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-role-600 ring-1 ring-line"><Icon className="h-4 w-4" /></span>
                  <p className="mt-3 text-[13px] font-semibold text-ink">{title}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-ink-3">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.section>
      )}
     </motion.div>

      {/* ── VOICE BOOKING MODAL ── */}
      {showVoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          style={{ background: "rgba(11,31,36,0.42)", backdropFilter: "blur(12px)" }}
          onClick={e => { if (e.target === e.currentTarget) setShowVoiceModal(false) }}
        >
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto"
          >
            <VoiceBookingSession
              reason="appointment"
              reasonLabel="Doctor Appointment"
              onClose={() => setShowVoiceModal(false)}
            />
          </motion.div>
        </div>
      )}
    </div>
  )
}
