import { useCallback, useEffect } from "react"
import { useStore } from "@/store/useStore"
import { getQueueLength } from "@/lib/offline"
import { useState } from "react"

export function useOffline() {
  const { isOnline, setOnline } = useStore()
  const [queueCount, setQueueCount] = useState(0)

  const refreshQueue = useCallback(async () => {
    const count = await getQueueLength()
    setQueueCount(count)
  }, [])

  useEffect(() => {
    const handleOnline  = () => { setOnline(true);  refreshQueue() }
    const handleOffline = () => setOnline(false)

    window.addEventListener("online",  handleOnline)
    window.addEventListener("offline", handleOffline)

    return () => {
      window.removeEventListener("online",  handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [setOnline, refreshQueue])

  useEffect(() => { void Promise.resolve().then(refreshQueue) }, [isOnline, refreshQueue])

  return { isOnline, queueCount }
}
