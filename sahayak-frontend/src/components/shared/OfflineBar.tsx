import { motion, AnimatePresence } from "framer-motion"
import { WifiOff, RefreshCw } from "lucide-react"
import { useOffline } from "@/hooks/useOffline"

/** Thin status strip: only appears while offline or while a queue is syncing. */
export function OfflineBar() {
  const { isOnline, queueCount } = useOffline()
  const show = !isOnline || queueCount > 0

  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
          role="status"
        >
          <div
            className={`flex items-center justify-center gap-2 py-1.5 text-[12px] font-semibold ${
              isOnline ? "bg-care-600 text-white" : "bg-amber-100 text-amber-900"
            }`}
          >
            {isOnline ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin" />
                Syncing {queueCount} saved {queueCount === 1 ? "record" : "records"}…
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                You are offline. Everything you enter is saved on this device and syncs later.
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
