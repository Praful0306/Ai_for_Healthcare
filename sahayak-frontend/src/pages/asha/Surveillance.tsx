import { useState } from "react"
import { motion } from "framer-motion"
import { Activity, Plus, AlertTriangle, TrendingUp, Search } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { formatDate } from "@/lib/utils"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"

interface CaseReport {
  id: string; disease: string; village: string; count: number; date: string; status: "open"|"resolved"|"escalated"
}

const INIT: CaseReport[] = [
  { id:"1", disease:"Malaria",         village:"Rampur",    count:3, date: new Date().toISOString(),  status:"open" },
  { id:"2", disease:"Dengue",          village:"Ganeshpur", count:2, date: new Date(Date.now()-86400000).toISOString(), status:"escalated" },
  { id:"3", disease:"Acute Diarrhoea", village:"Sultanpur", count:5, date: new Date(Date.now()-2*86400000).toISOString(), status:"resolved" },
  { id:"4", disease:"Typhoid",         village:"Rampur",    count:1, date: new Date(Date.now()-3*86400000).toISOString(), status:"resolved" },
]

const DISEASES = ["Malaria","Dengue","Acute Diarrhoea","Tuberculosis","Typhoid","Pneumonia","Cholera","Measles","Jaundice"]

const STATUS_STYLE: Record<string,string> = {
  open:       "bg-saffron-500/15 text-saffron-600 border-saffron-500/25",
  resolved:   "bg-emerald-500/15 text-emerald-600 border-emerald-500/25",
  escalated:  "bg-red-500/15 text-red-600 border-red-500/25",
}

const chartData = [
  { disease:"Malaria",    cases:12 },
  { disease:"Dengue",     cases:8  },
  { disease:"Diarrhoea",  cases:15 },
  { disease:"TB",         cases:4  },
  { disease:"Typhoid",    cases:6  },
]

export default function Surveillance() {
  const [cases,  setCases]  = useState<CaseReport[]>(INIT)
  const [adding, setAdding] = useState(false)
  const [form,   setForm]   = useState({ disease:"", village:"", count:"1" })

  function handleAdd() {
    if (!form.disease || !form.village) { toast.error("Select disease and enter village"); return }
    const newCase: CaseReport = {
      id: Date.now().toString(),
      disease: form.disease,
      village: form.village,
      count: parseInt(form.count) || 1,
      date: new Date().toISOString(),
      status: "open",
    }
    setCases(c => [newCase, ...c])
    setAdding(false)
    setForm({ disease:"", village:"", count:"1" })
    toast.success("Case reported successfully")
  }

  const totalOpen = cases.filter(c => c.status === "open").length
  const escalated = cases.filter(c => c.status === "escalated").length

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Surveillance</h2>
          <p className="text-ink-3 mt-0.5">Community disease outbreak reporting</p>
        </div>
        <Button className="gap-2 bg-brand-600 hover:bg-brand-700 text-white" onClick={() => setAdding(true)}>
          <Plus className="w-4 h-4" /> Report Case
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="bg-surface border-line">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-extrabold text-ink">{cases.length}</p>
            <p className="text-xs text-ink-3 mt-1">Total Reports</p>
          </CardContent>
        </Card>
        <Card className="bg-surface border-line">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-extrabold text-saffron-600">{totalOpen}</p>
            <p className="text-xs text-ink-3 mt-1">Open Cases</p>
          </CardContent>
        </Card>
        <Card className="bg-red-500/5 border-red-500/20">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-extrabold text-red-600">{escalated}</p>
            <p className="text-xs text-ink-3 mt-1">Escalated</p>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card className="bg-surface border-line">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-ink flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-600" /> Disease Trend (Last 30 days)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={chartData} barSize={32}>
              <XAxis dataKey="disease" tick={{ fill:"#607479", fontSize:11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill:"#607479", fontSize:11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background:"#FFFFFF", border:"1px solid #E1E7E5", borderRadius:8 }} cursor={{ fill:"rgba(11,31,36,0.034)" }} />
              <Bar dataKey="cases" fill="#F05A26" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Add case form */}
      {adding && (
        <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}>
          <Card className="bg-surface border-brand-500/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-ink">Report New Case</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-3 gap-3">
                <Select value={form.disease} onValueChange={v => setForm(f => ({...f, disease:v}))}>
                  <SelectTrigger className="bg-surface-2 border-line text-ink h-9">
                    <SelectValue placeholder="Select disease…" />
                  </SelectTrigger>
                  <SelectContent className="bg-surface border-line">
                    {DISEASES.map(d => <SelectItem key={d} value={d} className="text-ink focus:bg-surface-3">{d}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Village name" value={form.village} onChange={e => setForm(f => ({...f, village:e.target.value}))} className="bg-surface-2 border-line text-ink h-9" />
                <Input type="number" placeholder="# cases" min={1} value={form.count} onChange={e => setForm(f => ({...f, count:e.target.value}))} className="bg-surface-2 border-line text-ink h-9" />
              </div>
              <div className="flex gap-3 mt-3">
                <Button className="bg-brand-600 hover:bg-brand-700 text-white h-9 text-sm" onClick={handleAdd}>Submit Report</Button>
                <Button variant="outline" className="border-line text-ink-3 hover:text-ink h-9 text-sm" onClick={() => setAdding(false)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Case list */}
      <div className="space-y-2">
        {cases.map((c, i) => (
          <motion.div
            key={c.id}
            initial={{ opacity:0, y:8 }}
            animate={{ opacity:1, y:0 }}
            transition={{ delay: i * 0.05 }}
            className="flex items-center justify-between p-4 rounded-xl bg-surface border border-line"
          >
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <p className="text-sm font-semibold text-ink">{c.disease}</p>
                <Badge className={`text-[10px] ${STATUS_STYLE[c.status]}`}>{c.status}</Badge>
              </div>
              <p className="text-xs text-ink-3">{c.village} · {c.count} case{c.count > 1 ? "s" : ""} · {formatDate(c.date)}</p>
            </div>
            <div className="flex gap-2">
              {c.status === "open" && (
                <Button
                  size="sm"
                  className="h-7 text-xs bg-red-600/80 hover:bg-red-600 text-white"
                  onClick={() => {
                    setCases(cases => cases.map(cr => cr.id === c.id ? {...cr, status:"escalated"} : cr))
                    toast.warning("Case escalated to PHC")
                  }}
                >
                  Escalate
                </Button>
              )}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
