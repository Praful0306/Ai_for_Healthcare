/**
 * SOS button for the ASHA and patient dashboards.
 * One tap opens the emergency sheet; a second tap dials 108 through the
 * phone line (tel: link), so it works even with no internet.
 */
import { useState } from "react"
import { Siren, Phone, MapPin, Copy, ExternalLink, UserRound, Loader2 } from "lucide-react"
import { toast } from "sonner"
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { getAshaContact, type AshaContact } from "@/lib/api"

type Loc = { lat: number; lng: number; acc: number } | null

const OTHER_LINES = [
  { num: "112", label: "All emergencies", sub: "Police · fire · ambulance" },
  { num: "102", label: "Mother & baby", sub: "Pregnancy & newborn transport" },
]

export function SosButton({ role }: { role: "asha" | "patient" }) {
  const [open, setOpen] = useState(false)
  const [loc, setLoc] = useState<Loc>(null)
  const [locState, setLocState] = useState<"idle" | "busy" | "denied">("idle")
  const [asha, setAsha] = useState<AshaContact | null>(null)

  // On open: find the caller's location (to read out to the operator) and,
  // for patients, their ASHA worker's number.
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) return
    if (!loc && "geolocation" in navigator) {
      setLocState("busy")
      navigator.geolocation.getCurrentPosition(
        (p) => { setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); setLocState("idle") },
        () => setLocState("denied"),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      )
    }
    if (role === "patient" && !asha) {
      getAshaContact().then(setAsha).catch(() => setAsha({ found: false }))
    }
  }

  const coords = loc ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}` : ""
  const mapsUrl = loc ? `https://maps.google.com/?q=${loc.lat},${loc.lng}` : ""

  const copyLoc = async () => {
    try {
      await navigator.clipboard.writeText(`${coords} ${mapsUrl}`)
      toast.success("Location copied")
    } catch {
      toast.error("Could not copy")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="SOS: call 108 emergency ambulance"
          title="SOS: call 108"
          className="relative flex items-center gap-1.5 h-8 pl-2.5 pr-3 rounded-full text-xs font-bold text-white
                     bg-red-600 hover:bg-red-500 active:scale-95 transition-all duration-150
                     shadow-[0_0_0_1px_rgba(239,68,68,0.5),0_4px_14px_rgba(220,38,38,0.45)]
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2"
        >
          <span className="relative flex w-2 h-2">
            <span className="absolute inline-flex w-full h-full rounded-full bg-white opacity-75 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-white" />
          </span>
          <Siren className="w-3.5 h-3.5" />
          <span>SOS<span className="hidden sm:inline"> 108</span></span>
        </button>
      </DialogTrigger>

      <DialogContent className="max-w-md w-[calc(100%-2rem)] rounded-2xl p-5 gap-4">
        <DialogHeader className="text-left space-y-1">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <span className="flex items-center justify-center w-8 h-8 rounded-full bg-red-600 text-white">
              <Siren className="w-4 h-4" />
            </span>
            Emergency help
          </DialogTitle>
          <DialogDescription>
            Tap to call. It uses your phone line, so it works without internet.
          </DialogDescription>
        </DialogHeader>

        {/* Main action: 108 */}
        <a
          href="tel:108"
          className="flex items-center justify-between gap-3 w-full rounded-2xl px-5 py-4 bg-red-600 hover:bg-red-500
                     text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
        >
          <span className="flex items-center gap-3">
            <Phone className="w-6 h-6" />
            <span className="text-left">
              <span className="block text-2xl font-extrabold leading-none tracking-tight">Call 108</span>
              <span className="block text-xs text-red-100 mt-1">Free ambulance · 24×7</span>
            </span>
          </span>
          <span className="text-xs font-semibold bg-white/20 rounded-full px-2.5 py-1">Tap to dial</span>
        </a>

        {/* Other lines */}
        <div className="grid grid-cols-2 gap-2">
          {OTHER_LINES.map((l) => (
            <a
              key={l.num}
              href={`tel:${l.num}`}
              className="rounded-xl border border-border px-3 py-2.5 hover:bg-red-500/10 hover:border-red-500/40 transition-colors"
            >
              <span className="flex items-baseline gap-1.5">
                <span className="text-lg font-extrabold text-red-600 dark:text-red-400">{l.num}</span>
                <span className="text-sm font-semibold text-foreground">{l.label}</span>
              </span>
              <span className="block text-[11px] text-muted-foreground mt-0.5">{l.sub}</span>
            </a>
          ))}
        </div>

        {/* Patient: their own ASHA worker */}
        {role === "patient" && asha?.found && asha.phone && (
          <a
            href={`tel:${asha.phone}`}
            className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5 hover:bg-emerald-500/10 hover:border-emerald-500/40 transition-colors"
          >
            <UserRound className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-foreground truncate">Call my ASHA: {asha.name ?? "ASHA worker"}</span>
              <span className="block text-[11px] text-muted-foreground">{asha.phone}</span>
            </span>
            <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </a>
        )}

        {/* Location to read out to the operator */}
        <div className="rounded-xl bg-muted/60 px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <MapPin className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            Your location (tell the operator)
          </div>
          {loc ? (
            <div className="mt-1.5 flex items-center gap-2">
              <span className="font-mono text-sm text-foreground">{coords}</span>
              <span className="text-[11px] text-muted-foreground">±{Math.round(loc.acc)} m</span>
              <span className="flex-1" />
              <button type="button" onClick={copyLoc} aria-label="Copy location"
                className="p-1.5 rounded-lg hover:bg-background text-muted-foreground hover:text-foreground">
                <Copy className="w-3.5 h-3.5" />
              </button>
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer" aria-label="Open in maps"
                className="p-1.5 rounded-lg hover:bg-background text-muted-foreground hover:text-foreground">
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground flex items-center gap-1.5">
              {locState === "busy" && <Loader2 className="w-3 h-3 animate-spin" />}
              {locState === "busy" ? "Finding your location…"
                : locState === "denied" ? "Location is off. Tell the operator your village and a nearby landmark."
                : "Location not available on this device."}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
