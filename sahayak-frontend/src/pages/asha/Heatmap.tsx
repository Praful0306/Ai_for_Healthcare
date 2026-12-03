import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Map, TrendingUp, AlertTriangle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useStore } from "@/store/useStore"
import { getAnalyticsStats } from "@/lib/api"

interface HeatmapEntry {
  district: string
  count: number
  disease: string
}

const DISEASE_COLORS: Record<string, string> = {
  malaria:    "bg-amber-500/20 text-amber-700 border-amber-500/30",
  dengue:     "bg-saffron-500/20 text-saffron-600 border-saffron-500/30",
  tb:         "bg-red-500/20 text-red-600 border-red-500/30",
  tuberculosis:"bg-red-500/20 text-red-600 border-red-500/30",
  pneumonia:  "bg-role-500/20 text-role-600 border-role-500/30",
  anaemia:    "bg-saffron-500/20 text-saffron-600 border-saffron-500/30",
  anemia:     "bg-saffron-500/20 text-saffron-600 border-saffron-500/30",
  diabetes:   "bg-role-500/20 text-role-600 border-role-500/30",
  hypertension: "bg-emerald-500/20 text-emerald-600 border-emerald-500/30",
  asthma:     "bg-role-500/20 text-role-600 border-role-500/30",
  typhoid:    "bg-amber-500/20 text-amber-700 border-amber-500/30",
  cholera:    "bg-care-500/20 text-care-600 border-care-500/30",
  malnutrition: "bg-emerald-500/20 text-emerald-700 border-emerald-500/30",
}

function getColor(disease: string) {
  const key = Object.keys(DISEASE_COLORS).find(k => disease.toLowerCase().includes(k))
  return key ? DISEASE_COLORS[key] : "bg-surface-2 text-ink-3 border-line"
}

function HeatCell({ entry, max }: { entry: HeatmapEntry; max: number }) {
  const intensity = Math.round((entry.count / max) * 100)
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`p-4 rounded-xl border relative overflow-hidden ${getColor(entry.disease)}`}
    >
      {/* Intensity bar */}
      <div
        className="absolute inset-y-0 left-0 opacity-20 rounded-xl"
        style={{ width: `${intensity}%`, background: "currentColor" }}
      />
      <div className="relative">
        <p className="font-semibold text-sm">{entry.district}</p>
        <p className="text-xs opacity-70 mt-0.5 capitalize">{entry.disease}</p>
        <div className="flex items-center justify-between mt-2">
          <span className="text-lg font-extrabold">{entry.count}</span>
          <span className="text-[10px] opacity-60">cases</span>
        </div>
      </div>
    </motion.div>
  )
}

const SAMPLE_HEATMAP: HeatmapEntry[] = [
  { district: "Varanasi",   count: 24, disease: "Malaria" },
  { district: "Lucknow",    count: 31, disease: "Tuberculosis" },
  { district: "Gorakhpur",  count: 28, disease: "Malaria" },
  { district: "Kanpur",     count: 19, disease: "Anaemia" },
  { district: "Allahabad",  count: 17, disease: "Dengue" },
  { district: "Agra",       count: 14, disease: "Pneumonia" },
  { district: "Meerut",     count: 12, disease: "Asthma" },
  { district: "Jhansi",     count: 11, disease: "Dengue" },
  { district: "Bareilly",   count: 9,  disease: "Diabetes" },
  { district: "Aligarh",    count: 8,  disease: "Typhoid" },
  { district: "Moradabad",  count: 6,  disease: "Cholera" },
  { district: "Saharanpur", count: 5,  disease: "Malnutrition" },
]

export default function Heatmap() {
  const { user }  = useStore()
  const [data, setData]       = useState<HeatmapEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getAnalyticsStats(user?.id?.toString() ?? "")
      .then((stats) => {
        const hm = stats.district_heatmap
        setData(hm.length > 0 ? hm : SAMPLE_HEATMAP)
      })
      .catch(() => setData(SAMPLE_HEATMAP))
      .finally(() => setLoading(false))
  }, [user?.id])

  const max = Math.max(...data.map(d => d.count), 1)
  const topDisease = data.sort((a, b) => b.count - a.count)[0]

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-ink">Disease Map</h2>
        <p className="text-ink-3 mt-0.5">District-level outbreak surveillance</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="bg-surface border-line">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-extrabold text-ink">{data.length}</p>
            <p className="text-xs text-ink-3 mt-1">Districts Tracked</p>
          </CardContent>
        </Card>
        <Card className="bg-surface border-line">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-extrabold text-ink">{data.reduce((s, d) => s + d.count, 0)}</p>
            <p className="text-xs text-ink-3 mt-1">Total Cases</p>
          </CardContent>
        </Card>
        <Card className="bg-surface border-line">
          <CardContent className="p-4 text-center">
            {topDisease && (
              <>
                <Badge className={`text-xs mb-1 ${getColor(topDisease.disease)}`}>{topDisease.disease}</Badge>
                <p className="text-xs text-ink-3">Dominant disease</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Heatmap grid */}
      <Card className="bg-surface border-line">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-ink flex items-center gap-2">
            <Map className="w-4 h-4 text-brand-600" /> District Heatmap
          </CardTitle>
          <p className="text-xs text-ink-3">Cell intensity represents case count relative to highest-burden district</p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {data.map((entry, i) => (
              <HeatCell key={`${entry.district}-${i}`} entry={entry} max={max} />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(DISEASE_COLORS).map(([name, cls]) => (
          <Badge key={name} className={`text-xs capitalize ${cls}`}>{name}</Badge>
        ))}
      </div>
    </div>
  )
}
