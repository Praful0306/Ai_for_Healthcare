import { useEffect, useState, useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { motion } from "framer-motion"
import {
  Users, Calendar, AlertTriangle, Heart, FileText, ChevronRight, FolderOpen,
  RefreshCw, PhoneCall, Clock, Stethoscope, KeyRound, BarChart3,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { RiskBadge } from "@/components/shared/RiskBadge"
import { useStore } from "@/store/useStore"
import { getDoctorPatients, getDoctorAppointments, type Patient, type AppointmentItem } from "@/lib/api"
import { formatDate } from "@/lib/utils"
import { isDemoMode, demoAppointments, demoGet, demoHealthRecords, onSync, type DemoHealthRecord } from "@/lib/demoStore"
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts"
import { PageHero, StatCard, Panel } from "@/components/dashboard/kit"
import { rise, riseGroup } from "@/lib/variants"
import { CHART_TOOLTIP, CHART_AXIS, CHART_GRID, PALETTE } from "@/lib/theme"

/* Risk uses the same four colours everywhere in the app (traffic-light order). */
const RISK_COLORS: Record<string, string> = PALETTE.risk
const RISK_ORDER = ["EMERGENCY", "HIGH", "MEDIUM", "LOW"]

function riskAvatar(risk: string): string {
  switch (risk) {
    case "EMERGENCY": return "bg-red-50 text-red-700 ring-red-200"
    case "HIGH":      return "bg-saffron-50 text-saffron-700 ring-saffron-200"
    case "MEDIUM":    return "bg-amber-50 text-amber-800 ring-amber-200"
    default:          return "bg-emerald-50 text-emerald-700 ring-emerald-200"
  }
}
const initialsOf = (name: string) => name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()

/* ── PatientCard ──────────────────────────────────────────────────────────── */
function PatientCard({ p, onClick }: { p: Patient; onClick: () => void }) {
  const risk = p.risk_level ?? p.last_risk_level ?? "LOW"
  return (
    <motion.button
      variants={rise}
      onClick={onClick}
      className="group w-full rounded-[20px] border border-line bg-white p-4 text-left shadow-soft transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-lift"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold ring-1 ring-inset ${riskAvatar(risk)}`}>
            {initialsOf(p.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-ink">{p.name}</p>
            <p className="mt-0.5 text-[12px] text-ink-3">
              {p.age}y · {p.gender === "F" ? "Female" : p.gender === "M" ? "Male" : p.gender}{p.village ? ` · ${p.village}` : ""}
            </p>
          </div>
        </div>
        <RiskBadge level={risk} size="sm" />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12px] text-ink-3">
        <span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /><span className="num text-ink">{p.total_reports ?? 0}</span> reports</span>
        <span>{p.last_report_date ? `Last ${formatDate(p.last_report_date).split(",")[0]}` : "No report yet"}</span>
        <ChevronRight className="h-4 w-4 text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
      </div>
      {p.diagnosis && <p className="mt-2 truncate text-[12px] text-ink-2"><span className="font-semibold text-ink-3">Dx </span>{p.diagnosis}</p>}
    </motion.button>
  )
}

/* ══════════════════════════════════════════════════════════════════════════ */
/*  Main dashboard                                                            */
/* ══════════════════════════════════════════════════════════════════════════ */

export default function DoctorDashboard() {
  const navigate                = useNavigate()
  const { user }                = useStore()
  const [patients,      setPatients]      = useState<Patient[]>([])
  const [todayAppts,    setTodayAppts]    = useState<AppointmentItem[]>([])
  const [loading,       setLoading]       = useState(true)
  const [fetchErr,      setFetchErr]      = useState("")
  const [healthRecords, setHealthRecords] = useState<DemoHealthRecord[]>([])
  const [loadedAt,      setLoadedAt]      = useState(0)

  const doctorId = user?.id as number | undefined

  const fetchData = useCallback(() => {
    setFetchErr("")
    setLoadedAt(Date.now())

    // ── Demo mode: load from localStorage ──────────────────────────
    if (isDemoMode()) {
      const todayStr = new Date().toISOString().slice(0, 10)
      const allAppts = demoAppointments.getAll()
      const allItems: AppointmentItem[] = allAppts
        .map(a => {
          const [date, time] = a.preferred_time.split(" ")
          return {
            id:           parseInt(a.id),
            patient_name: a.patient_name,
            date:         date ?? todayStr,
            time:         time ?? "10:00",
            status:       a.status === "pending" ? "booked" : a.status,
            reason:       a.reason,
            is_today:     (date ?? todayStr) === todayStr,
            is_manual:    false,
          } as AppointmentItem
        })
      // Show today's appointments in the "Today's Appointments" section
      setTodayAppts(allItems.filter(a => a.is_today))
      // Show demo patients from ASHA patients store if any, otherwise empty
      const demoPatients = demoGet<Patient[]>("asha_patients", [])
      setPatients(demoPatients)
      setLoading(false)
      return
    }

    // ── Real backend ────────────────────────────────────────────────
    const prom1 = getDoctorPatients()
      .then(p => setPatients(p))
      .catch(err => {
        setFetchErr(err instanceof Error ? err.message : "Failed to load patients")
        setPatients([])
      })
    const prom2 = doctorId
      ? getDoctorAppointments(doctorId, 1)
          .then(a => setTodayAppts(a.filter(x => x.is_today)))
          .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err)
            const isOffline = msg.includes("Failed to fetch") || msg.includes("NetworkError") ||
              msg.includes("net::ERR") || msg.includes("timed out") || msg.includes("Backend is starting")
            if (isOffline) {
              const todayStr = new Date().toISOString().slice(0, 10)
              const todayItems: AppointmentItem[] = demoAppointments.getAll()
                .filter(a => a.preferred_time.startsWith(todayStr))
                .map(a => {
                  const [date, time] = a.preferred_time.split(" ")
                  return {
                    id:           parseInt(a.id),
                    patient_name: a.patient_name,
                    date:         date ?? todayStr,
                    time:         time ?? "10:00",
                    status:       a.status === "pending" ? "booked" : a.status,
                    reason:       a.reason,
                    is_today:     true,
                    is_manual:    false,
                  } as AppointmentItem
                })
              setTodayAppts(todayItems)
            }
          })
      : Promise.resolve()
    Promise.all([prom1, prom2]).finally(() => setLoading(false))
  }, [doctorId])

  useEffect(() => {
    void Promise.resolve().then(fetchData)
    const onFocus = () => fetchData()
    window.addEventListener("focus", onFocus)
    const interval = setInterval(fetchData, 30_000)
    // In demo mode, subscribe to cross-store sync so patient bookings appear instantly
    const unsub = isDemoMode() ? onSync(fetchData) : undefined
    return () => {
      window.removeEventListener("focus", onFocus)
      clearInterval(interval)
      unsub?.()
    }
  }, [fetchData])

  // Demo mode: load health records and subscribe to live updates from ASHA calls
  useEffect(() => {
    if (!isDemoMode()) return
    const load = () => setHealthRecords(demoHealthRecords.getAll())
    load()
    return onSync(load)
  }, [])

  /* Derived data — everything below comes from the patients and appointments loaded above */
  const riskOf = (p: Patient) => p.risk_level ?? p.last_risk_level ?? "LOW"
  const riskDist = RISK_ORDER
    .map(name => ({ name, value: patients.filter(p => riskOf(p) === name).length }))
    .filter(r => r.value > 0)
  const highRisk = patients.filter(p => ["HIGH", "EMERGENCY"].includes(riskOf(p)))

  const weekAgo = loadedAt - 7 * 86400000
  const reportsThisWeek = patients.filter(p => p.last_report_date && new Date(p.last_report_date).getTime() >= weekAgo).length

  const conditions = Object.entries(
    patients.reduce<Record<string, number>>((acc, p) => {
      if (!p.diagnosis) return acc
      const key = p.diagnosis.replace(/\b(suspect(ed)?|screening|follow-?up)\b/gi, "").trim() || p.diagnosis
      acc[key] = (acc[key] ?? 0) + 1
      return acc
    }, {}),
  ).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6)

  const lastName = user?.name?.replace(/^Dr\.?\s*/i, "").split(" ").slice(-1)[0] ?? "Doctor"

  /* ── Render ─────────────────────────────────────────────────────────────── */
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
     <motion.div variants={riseGroup} initial="hidden" animate="visible" className="space-y-6">

      <PageHero
        eyebrow={<><Stethoscope className="h-3.5 w-3.5" /> Doctor · <span lang="hi" className="font-devanagari">डॉक्टर</span></>}
        title="Welcome,"
        highlight={`Dr. ${lastName}`}
        sub={<><Clock className="h-3.5 w-3.5" />{formatDate(new Date())}<span className="text-ink-4">·</span>{todayAppts.length} appointment{todayAppts.length !== 1 ? "s" : ""} today{highRisk.length > 0 && <><span className="text-ink-4">·</span><span className="font-semibold text-red-700">{highRisk.length} high-risk</span></>}</>}
        actions={<>
          <button onClick={fetchData} title="Refresh" aria-label="Refresh"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong bg-white text-ink-2 shadow-soft transition-colors hover:bg-surface-2 hover:text-ink">
            <RefreshCw className="h-4 w-4" />
          </button>
          <button onClick={() => navigate("/doctor/access")}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-role-600 px-4 text-[14px] font-semibold text-white shadow-[0_12px_24px_-14px_rgb(var(--role-600)/0.9)] transition-colors hover:bg-role-700">
            <KeyRound className="h-4 w-4" /> Open a record
          </button>
        </>}
      />

      {/* ── Stats ── */}
      <motion.div variants={riseGroup} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[158px] rounded-[22px] bg-surface-2" />)
          : <>
              <StatCard label="Patients" value={patients.length} icon={Users} tone="role" />
              <StatCard label="High risk" value={highRisk.length} icon={AlertTriangle} tone="risk" />
              <StatCard label="Reports this week" value={reportsThisWeek} icon={FileText} tone="neutral" />
              <StatCard label="Appointments today" value={todayAppts.length} icon={Calendar} tone="neutral" onClick={() => navigate("/doctor/appointments")} />
            </>}
      </motion.div>

      {/* ── High-risk first ── */}
      {highRisk.length > 0 && (
        <Panel title="Review first" sub="High-risk and emergency patients" icon={AlertTriangle} tone="risk" className="ring-1 ring-red-100" bodyClassName="p-3">
          <ul className="divide-y divide-line">
            {highRisk.slice(0, 4).map((p) => (
              <li key={p.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ring-1 ring-inset ${riskAvatar(riskOf(p))}`}>{initialsOf(p.name)}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                    <p className="mt-0.5 truncate text-[12px] text-ink-3">{p.age}y · {p.village ?? "—"} · {p.diagnosis ?? "—"}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <RiskBadge level={riskOf(p)} size="sm" />
                  <Button size="sm" className="h-8 rounded-lg bg-ink px-3 text-[12px] text-white hover:bg-ink/90" onClick={() => navigate(`/doctor/patient/${p.id}`)}>
                    Open record
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* ── Appointments + risk mix ── */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Today's appointments" icon={Calendar} bodyClassName="p-3"
          sub={todayAppts.length ? `${todayAppts.length} booked · updates live from the voice agent` : "Bookings from the voice agent appear here"}
          action={<button onClick={() => navigate("/doctor/appointments")} className="inline-flex items-center gap-1 text-[13px] font-semibold text-role-700 hover:underline">All <ChevronRight className="h-3.5 w-3.5" /></button>}>
          {loading ? (
            <div className="space-y-2 p-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl bg-surface-2" />)}</div>
          ) : todayAppts.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <Calendar className="h-8 w-8 text-ink-4" />
              <p className="text-sm font-medium text-ink-2">No appointments today</p>
              <p className="max-w-xs text-xs text-ink-3">When a patient books by voice, the visit shows up here straight away.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {todayAppts.slice(0, 6).map((a) => (
                <li key={a.id} className="flex items-center gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-surface-2/70">
                  <span className="num w-14 shrink-0 rounded-lg bg-role-50 py-1.5 text-center text-[12.5px] font-semibold text-role-700 ring-1 ring-inset ring-role-200">
                    {a.time?.slice(0, 5) || "--"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{a.patient_name || "Unknown"}</p>
                    <p className="mt-0.5 truncate text-[12px] text-ink-3">{a.reason || "Consultation"}</p>
                  </div>
                  {a.is_manual && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">Priority</span>}
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                    {a.status === "confirmed" ? "Confirmed" : "Booked"}
                  </span>
                </li>
              ))}
              {todayAppts.length > 6 && (
                <li className="px-3 py-3 text-center text-xs text-ink-3">
                  +{todayAppts.length - 6} more · <button onClick={() => navigate("/doctor/appointments")} className="font-semibold text-role-700 hover:underline">view all</button>
                </li>
              )}
            </ul>
          )}
        </Panel>

        <Panel title="Risk mix" sub="Across your patients" icon={Heart}>
          {riskDist.length === 0 ? (
            <div className="flex h-[200px] items-center justify-center text-sm text-ink-3">No patient data yet</div>
          ) : (
            <>
              <div className="relative">
                <ResponsiveContainer width="100%" height={190}>
                  <PieChart>
                    <Pie data={riskDist} cx="50%" cy="50%" innerRadius={58} outerRadius={82} paddingAngle={2} dataKey="value" strokeWidth={0} cornerRadius={4}>
                      {riskDist.map((r) => <Cell key={r.name} fill={RISK_COLORS[r.name] ?? PALETTE.ink3} />)}
                    </Pie>
                    <Tooltip {...CHART_TOOLTIP} formatter={(v, n) => [`${v} patients`, String(n).charAt(0) + String(n).slice(1).toLowerCase()]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-[28px] font-semibold leading-none text-ink">{patients.length}</span>
                  <span className="mt-1 text-[11px] text-ink-3">patients</span>
                </div>
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-2">
                {riskDist.map((r) => (
                  <li key={r.name} className="flex items-center justify-between rounded-xl bg-surface-2/70 px-3 py-2 text-[12px]">
                    <span className="flex items-center gap-2 text-ink-2"><span className="h-2 w-2 rounded-full" style={{ background: RISK_COLORS[r.name] }} />{r.name.charAt(0) + r.name.slice(1).toLowerCase()}</span>
                    <span className="num font-semibold text-ink">{r.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>

      {/* ── Conditions ── */}
      {conditions.length > 0 && (
        <Panel title="Conditions in your list" sub="Most common working diagnoses" icon={BarChart3}>
          <ResponsiveContainer width="100%" height={Math.max(160, conditions.length * 38)}>
            <BarChart data={conditions} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid {...CHART_GRID} horizontal={false} vertical />
              <XAxis type="number" allowDecimals={false} domain={[0, (m: number) => Math.max(m, 2)]} {...CHART_AXIS} />
              <YAxis type="category" dataKey="name" width={150} {...CHART_AXIS} tick={{ fill: PALETTE.ink2, fontSize: 12 }} />
              <Tooltip {...CHART_TOOLTIP} formatter={(v) => [`${v} patients`, "Count"]} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={18} fill={PALETTE.cobalt[500]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      )}

      {/* ── Health call records (demo) ── */}
      {isDemoMode() && healthRecords.length > 0 && (
        <Panel title="Health call records" icon={PhoneCall} tone="saffron" bodyClassName="p-3"
          sub={`From ASHA calls · ${healthRecords.length} record${healthRecords.length !== 1 ? "s" : ""}`}>
          <ul className="divide-y divide-line">
            {healthRecords.slice(0, 6).map((rec) => (
              <li key={rec.id} className="flex items-start gap-3 px-3 py-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron-50 text-saffron-600"><PhoneCall className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-ink">{rec.patient_name}</p>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-medium text-ink-2">{rec.title}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-3">{rec.summary}</p>
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-4"><Clock className="h-3 w-3" />{rec.created_at ? formatDate(rec.created_at) : "—"}</p>
                </div>
                <RiskBadge level={rec.risk_level} size="sm" />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* ── My patients ── */}
      <Panel title="My patients" icon={Users} sub={!loading && patients.length > 0 ? `${patients.length} linked to you` : "Patients who shared their record"}
        action={<Button size="sm" className="h-9 rounded-xl bg-role-600 px-3 text-[12.5px] text-white hover:bg-role-700" onClick={() => navigate("/doctor/access")}>
          <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Add by code
        </Button>}>
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl bg-surface-2" />)}</div>
        ) : fetchErr ? (
          <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle className="h-6 w-6" /></span>
            <div>
              <p className="text-sm font-semibold text-red-700">Could not load patients</p>
              <p className="mt-1 max-w-xs text-xs text-ink-3">{fetchErr}</p>
            </div>
            <button onClick={fetchData} className="flex items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2 text-sm text-ink-2 hover:bg-surface-2"><RefreshCw className="h-3.5 w-3.5" /> Try again</button>
          </div>
        ) : patients.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-role-50 text-role-600"><FolderOpen className="h-7 w-7" /></span>
            <div>
              <p className="font-semibold text-ink">No patients linked yet</p>
              <p className="mt-1 max-w-xs text-sm text-ink-3">Ask the patient for their share code and enter it to open their record.</p>
            </div>
            <Button size="sm" className="rounded-xl bg-role-600 text-white hover:bg-role-700" onClick={() => navigate("/doctor/access")}>Enter a share code</Button>
          </div>
        ) : (
          <motion.div variants={riseGroup} initial="hidden" animate="visible" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {patients.map((p) => <PatientCard key={p.id} p={p} onClick={() => navigate(`/doctor/patient/${p.id}`)} />)}
          </motion.div>
        )}
      </Panel>
     </motion.div>
    </div>
  )
}
