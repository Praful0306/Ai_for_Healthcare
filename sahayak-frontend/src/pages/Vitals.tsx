import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  HeartPulse, Activity, Thermometer, Droplets, Wind, TrendingUp, TrendingDown, Minus,
  AlertTriangle, CheckCircle2, Info
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import {
  AreaChart, Area, BarChart, Bar, RadialBarChart, RadialBar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Cell, Legend
} from "recharts"
import { getReports, type MedicalReport } from "@/lib/api"
import { useStore } from "@/store/useStore"
import { formatDate } from "@/lib/utils"

// ── ICMR Normal Ranges ────────────────────────────────────────────────────────
const RANGES = {
  heart_rate:          { min: 60,  max: 100, unit: "bpm",   label: "Heart Rate",      icon: HeartPulse,  color: "#DC2626", gradId: "hrGrad"   },
  spo2:                { min: 95,  max: 100, unit: "%",     label: "SpO₂",            icon: Activity,    color: "#16A34A", gradId: "spo2Grad" },
  temperature:         { min: 36.1,max: 37.2,unit: "°C",   label: "Temperature",     icon: Thermometer, color: "#F05A26", gradId: "tmpGrad"  },
  bp_systolic:         { min: 90,  max: 120, unit: "mmHg",  label: "BP Systolic",     icon: Wind,        color: "#4166E3", gradId: "bpGrad"   },
  hemoglobin:          { min: 11,  max: 17,  unit: "g/dL",  label: "Hemoglobin",      icon: Droplets,    color: "#F05A26", gradId: "hbGrad"   },
  blood_sugar_fasting: { min: 70,  max: 100, unit: "mg/dL", label: "Fasting Sugar",   icon: Activity,    color: "#D97706", gradId: "bsGrad"   },
}

type VitalKey = keyof typeof RANGES

// ── Mock data (used when no real reports) ─────────────────────────────────────
const MOCK: MedicalReport[] = [
  { id: 1, heart_rate: 80, spo2: 99, temperature: 36.6, bp_systolic: 116, bp_diastolic: 74, hemoglobin: 12.5, blood_sugar_fasting: 88,  created_at: "2026-04-11T09:00:00", risk_level: "LOW"    } as MedicalReport,
  { id: 2, heart_rate: 85, spo2: 98, temperature: 37.0, bp_systolic: 120, bp_diastolic: 76, hemoglobin: 11.8, blood_sugar_fasting: 95,  created_at: "2026-03-28T09:00:00", risk_level: "LOW"    } as MedicalReport,
  { id: 3, heart_rate: 95, spo2: 96, temperature: 38.2, bp_systolic: 128, bp_diastolic: 82, hemoglobin: 9.2,  blood_sugar_fasting: 102, created_at: "2026-02-14T09:00:00", risk_level: "MEDIUM" } as MedicalReport,
  { id: 4, heart_rate: 78, spo2: 99, temperature: 36.8, bp_systolic: 112, bp_diastolic: 72, hemoglobin: 12.9, blood_sugar_fasting: 85,  created_at: "2026-01-20T09:00:00", risk_level: "LOW"    } as MedicalReport,
  { id: 5, heart_rate: 72, spo2: 99, temperature: 36.5, bp_systolic: 110, bp_diastolic: 70, hemoglobin: 13.1, blood_sugar_fasting: 82,  created_at: "2025-12-05T09:00:00", risk_level: "LOW"    } as MedicalReport,
]

// ── Helpers ───────────────────────────────────────────────────────────────────

function getStatus(key: VitalKey, val?: number | null) {
  if (val == null) return "unknown"
  const { min, max } = RANGES[key]
  if (val < min) return "low"
  if (val > max) return "high"
  return "normal"
}

function statusBadge(status: string) {
  if (status === "normal") return <Badge className="text-[10px] bg-emerald-500/15 text-emerald-600 border border-emerald-500/20">Normal</Badge>
  if (status === "high")   return <Badge className="text-[10px] bg-red-500/15 text-red-600 border border-red-500/20">High</Badge>
  if (status === "low")    return <Badge className="text-[10px] bg-amber-500/15 text-amber-700 border border-amber-500/20">Low</Badge>
  return null
}

// ── Custom Tooltip ────────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface border border-line rounded-xl p-3 shadow-xl text-xs">
      <p className="text-ink-3 mb-2">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-ink-2">{p.name}:</span>
          <span className="text-ink font-bold">{p.value}</span>
        </div>
      ))}
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function Vitals() {
  const { user } = useStore()
  const [reports, setReports] = useState<MedicalReport[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user?.id) { setReports(MOCK); setLoading(false); return }
    getReports(user.id)
      .then((r) => setReports(r.length > 0 ? r : MOCK))
      .catch(() => setReports(MOCK))
      .finally(() => setLoading(false))
  }, [user?.id])

  // Chronological for charts (oldest → newest)
  const chronological = [...reports].reverse().slice(-8)

  const chartData = chronological.map((r) => ({
    date:  r.created_at ? formatDate(r.created_at).split(" ")[0] : "—",
    HR:    r.heart_rate,
    SpO2:  r.spo2,
    Temp:  r.temperature,
    BPSys: r.bp_systolic,
    Hb:    r.hemoglobin,
    Sugar: r.blood_sugar_fasting,
  }))

  // Latest values for summary cards
  const latest = reports[0]

  // Gauge data for radial chart
  const gaugeItems: { name: string; value: number; fill: string; max: number }[] = [
    { name: "Heart Rate", value: latest?.heart_rate ?? 0,   fill: "#DC2626", max: 160 },
    { name: "SpO₂",       value: latest?.spo2 ?? 0,         fill: "#16A34A", max: 100 },
    { name: "Hemoglobin", value: (latest?.hemoglobin ?? 0) * 10, fill: "#F05A26", max: 170 },
  ]

  // Vital summary cards
  const summaryCards = (Object.entries(RANGES) as [VitalKey, typeof RANGES[VitalKey]][]).map(([key, cfg]) => {
    const val = latest?.[key as keyof MedicalReport] as number | undefined
    const prev = reports[1]?.[key as keyof MedicalReport] as number | undefined
    const status = getStatus(key, val)
    const trend = val == null || prev == null ? "flat"
      : val > prev ? "up" : val < prev ? "down" : "flat"
    return { key, val, prev, status, trend, ...cfg }
  })

  const fadeUp = {
    hidden: { opacity: 0, y: 16 },
    visible: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.4, delay: i * 0.06 } }),
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-ink-3 text-sm">Loading vitals…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={0}>
        <h2 className="text-2xl font-bold text-ink">Vitals Analysis</h2>
        <p className="text-ink-3 mt-0.5">
          {reports.length} reading{reports.length !== 1 ? "s" : ""} on file
          {latest?.created_at && (
            <span className="ml-2 text-ink-3">· Last updated {formatDate(latest.created_at)}</span>
          )}
        </p>
      </motion.div>

      {/* Summary metric cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {summaryCards.map(({ key, val, status, trend, label, unit, color, icon: Icon }, i) => (
          <motion.div key={key} variants={fadeUp} initial="hidden" animate="visible" custom={i + 1}>
            <Card className={`bg-surface border-line relative overflow-hidden cursor-default hover:border-line transition-colors ${
              status === "high"   ? "ring-1 ring-red-500/30"
              : status === "low" ? "ring-1 ring-amber-500/30"
              : ""
            }`}>
              {/* Glow bar */}
              <div className="absolute top-0 left-0 right-0 h-0.5" style={{ background: color, opacity: 0.6 }} />
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <Icon className="w-4 h-4" style={{ color }} />
                  {trend === "up"   && <TrendingUp   className="w-3.5 h-3.5 text-red-600" />}
                  {trend === "down" && <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />}
                  {trend === "flat" && <Minus        className="w-3.5 h-3.5 text-ink-3" />}
                </div>
                <p className="text-xl font-extrabold text-ink leading-none">
                  {val != null ? val : <span className="text-ink-3 text-sm">—</span>}
                </p>
                <p className="text-[10px] text-ink-3 mt-0.5">{unit}</p>
                <p className="text-xs text-ink-3 mt-1.5 font-medium truncate">{label}</p>
                <div className="mt-2">{statusBadge(status)}</div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Charts Tabs */}
      <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={8}>
        <Tabs defaultValue="trend" className="space-y-4">
          <TabsList className="bg-surface border border-line">
            <TabsTrigger value="trend"  className="data-[state=active]:bg-brand-600 data-[state=active]:text-white text-ink-3 text-sm">Trend</TabsTrigger>
            <TabsTrigger value="vitals" className="data-[state=active]:bg-brand-600 data-[state=active]:text-white text-ink-3 text-sm">Vitals</TabsTrigger>
            <TabsTrigger value="blood"  className="data-[state=active]:bg-brand-600 data-[state=active]:text-white text-ink-3 text-sm">Blood</TabsTrigger>
          </TabsList>

          {/* Heart Rate + SpO2 trend */}
          <TabsContent value="trend">
            <Card className="bg-surface border-line">
              <CardHeader className="pb-2 flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold text-ink">Heart Rate & SpO₂ Trend</CardTitle>
                <div className="flex items-center gap-4 text-xs text-ink-3">
                  <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-[#DC2626] inline-block" />HR (bpm)</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-[#16A34A] inline-block" />SpO₂ (%)</span>
                </div>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="hrGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%"   stopColor="#DC2626" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#DC2626" stopOpacity={0}    />
                      </linearGradient>
                      <linearGradient id="spo2Grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%"   stopColor="#16A34A" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#16A34A" stopOpacity={0}    />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                    <Tooltip content={<ChartTooltip />} />
                    {/* ICMR normal zone */}
                    <ReferenceLine y={60}  stroke="#DC2626" strokeDasharray="4 4" strokeOpacity={0.3} />
                    <ReferenceLine y={100} stroke="#DC2626" strokeDasharray="4 4" strokeOpacity={0.3} />
                    <Area type="monotone" dataKey="HR"   stroke="#DC2626" fill="url(#hrGrad)"   strokeWidth={2.5} dot={{ fill: "#DC2626", r: 3, strokeWidth: 0 }} name="Heart Rate" />
                    <Area type="monotone" dataKey="SpO2" stroke="#16A34A" fill="url(#spo2Grad)" strokeWidth={2.5} dot={{ fill: "#16A34A", r: 3, strokeWidth: 0 }} name="SpO₂" />
                  </AreaChart>
                </ResponsiveContainer>

                {/* ICMR Reference note */}
                <div className="flex items-center gap-1.5 mt-2 text-xs text-ink-3">
                  <Info className="w-3 h-3" />
                  Dashed lines = ICMR normal boundaries (HR: 60–100 bpm, SpO₂: ≥95%)
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* BP + Temperature */}
          <TabsContent value="vitals">
            <div className="grid lg:grid-cols-2 gap-4">
              <Card className="bg-surface border-line">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-ink">Blood Pressure Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="bpGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%"   stopColor="#4166E3" stopOpacity={0.9} />
                          <stop offset="100%" stopColor="#4166E3" stopOpacity={0.5} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} domain={[70, 150]} />
                      <Tooltip content={<ChartTooltip />} />
                      <ReferenceLine y={120} stroke="#4166E3" strokeDasharray="4 4" strokeOpacity={0.4} label={{ value: "Normal Max", fill: "#607479", fontSize: 9 }} />
                      <Bar dataKey="BPSys" name="Systolic BP" fill="url(#bpGrad)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="bg-surface border-line">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-ink">Temperature Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="tmpGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%"   stopColor="#F05A26" stopOpacity={0.4} />
                          <stop offset="100%" stopColor="#F05A26" stopOpacity={0}   />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} domain={[35.5, 40]} />
                      <Tooltip content={<ChartTooltip />} />
                      <ReferenceLine y={37.2} stroke="#F05A26" strokeDasharray="4 4" strokeOpacity={0.4} label={{ value: "Fever threshold", fill: "#607479", fontSize: 9 }} />
                      <Area type="monotone" dataKey="Temp" stroke="#F05A26" fill="url(#tmpGrad)" strokeWidth={2.5}
                        dot={({ cx, cy, payload }) => {
                          const isFever = (payload.Temp ?? 0) > 37.2
                          return <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={4} fill={isFever ? "#DC2626" : "#F05A26"} stroke="none" />
                        }}
                        name="Temperature"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Blood markers */}
          <TabsContent value="blood">
            <div className="grid lg:grid-cols-2 gap-4">
              <Card className="bg-surface border-line">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-ink">Hemoglobin (g/dL)</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="hbGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%"   stopColor="#F05A26" stopOpacity={0.4} />
                          <stop offset="100%" stopColor="#F05A26" stopOpacity={0}   />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} domain={[6, 18]} />
                      <Tooltip content={<ChartTooltip />} />
                      <ReferenceLine y={11}  stroke="#F05A26" strokeDasharray="4 4" strokeOpacity={0.4} label={{ value: "Anaemia threshold", fill: "#607479", fontSize: 9 }} />
                      <ReferenceLine y={17}  stroke="#F05A26" strokeDasharray="4 4" strokeOpacity={0.3} />
                      <Area type="monotone" dataKey="Hb" stroke="#F05A26" fill="url(#hbGrad)" strokeWidth={2.5}
                        dot={({ cx, cy, payload }) => {
                          const isLow = (payload.Hb ?? 12) < 11
                          return <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={4} fill={isLow ? "#DC2626" : "#F05A26"} stroke="none" />
                        }}
                        name="Hemoglobin"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="bg-surface border-line">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-ink">Fasting Blood Sugar (mg/dL)</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                      <XAxis dataKey="date" tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#607479", fontSize: 10 }} axisLine={false} tickLine={false} domain={[60, 140]} />
                      <Tooltip content={<ChartTooltip />} />
                      <ReferenceLine y={100} stroke="#D97706" strokeDasharray="4 4" strokeOpacity={0.5} label={{ value: "Pre-diabetic", fill: "#607479", fontSize: 9 }} />
                      <ReferenceLine y={126} stroke="#DC2626" strokeDasharray="4 4" strokeOpacity={0.5} label={{ value: "Diabetic", fill: "#607479", fontSize: 9 }} />
                      <Bar dataKey="Sugar" name="Fasting Sugar" radius={[4, 4, 0, 0]}>
                        {chartData.map((entry, idx) => (
                          <Cell key={idx} fill={
                            (entry.Sugar ?? 0) >= 126 ? "#DC2626"
                            : (entry.Sugar ?? 0) >= 100 ? "#D97706"
                            : "#16A34A"
                          } />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </motion.div>

      {/* ICMR Reference Panel */}
      <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={9}>
        <Card className="bg-surface border-line">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-ink flex items-center gap-2">
              <Info className="w-4 h-4 text-brand-600" />
              ICMR Normal Reference Ranges
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Object.entries(RANGES) as [VitalKey, typeof RANGES[VitalKey]][]).map(([key, cfg]) => {
                const val = latest?.[key as keyof MedicalReport] as number | undefined
                const status = getStatus(key, val)
                const Icon = cfg.icon
                return (
                  <div key={key} className={`flex items-center gap-3 p-3 rounded-xl border ${
                    status === "high"   ? "border-red-500/25 bg-red-500/5"
                    : status === "low" ? "border-amber-500/25 bg-amber-500/5"
                    : "border-line bg-surface-2/60"
                  }`}>
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: cfg.color + "20" }}>
                      <Icon className="w-4 h-4" style={{ color: cfg.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-ink-3 font-medium truncate">{cfg.label}</p>
                      <p className="text-[10px] text-ink-3 mt-0.5">Normal: {cfg.min}–{cfg.max} {cfg.unit}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {val != null ? (
                        <>
                          <p className="text-sm font-bold text-ink">{val}</p>
                          <div className="mt-0.5">{statusBadge(status)}</div>
                        </>
                      ) : (
                        <p className="text-xs text-ink-3">No data</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Health alerts */}
            {summaryCards.some(c => c.status !== "normal" && c.val != null) && (
              <div className="mt-4 space-y-2">
                {summaryCards.filter(c => c.status !== "normal" && c.val != null).map(({ key, label, val, status, unit }) => (
                  <div key={key} className={`flex items-center gap-2 text-sm rounded-xl px-4 py-2.5 border ${
                    status === "high" ? "bg-red-500/10 border-red-500/20 text-red-700"
                    : "bg-amber-500/10 border-amber-500/20 text-amber-800"
                  }`}>
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span><strong>{label}</strong> is {status} ({val} {unit}) — consult your doctor</span>
                  </div>
                ))}
              </div>
            )}

            {summaryCards.every(c => c.status === "normal" || c.val == null) && (
              <div className="mt-4 flex items-center gap-2 text-sm text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                All recorded vitals are within ICMR normal range — good health!
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
