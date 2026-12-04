/**
 * Sahayak AI — Offline Queue
 * Uses IndexedDB (idb) to queue failed POST/PATCH requests
 * and replay them when the network reconnects.
 */
import { openDB, type IDBPDatabase } from "idb"

interface QueuedRequest {
  url: string
  method: string
  body: unknown
  headers: Record<string, string>
  timestamp: number
}

let dbPromise: Promise<IDBPDatabase> | null = null
const DB_VERSION = 2

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB("sahayak-offline", DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("queue")) {
          db.createObjectStore("queue", { autoIncrement: true, keyPath: "id" })
        }
      },
    })
  }
  return dbPromise
}

export async function queueRequest(
  url: string,
  method: string,
  body: unknown,
  headers: Record<string, string> = {}
) {
  const db = await getDB()
  await db.add("queue", {
    url,
    method,
    body,
    headers,
    timestamp: Date.now(),
  })
}

let flushing = false

export async function flushQueue() {
  if (flushing) return
  flushing = true
  try {
    await flushQueueOnce()
  } finally {
    flushing = false
  }
}

async function flushQueueOnce() {
  const db = await getDB()
  const keys = await db.getAllKeys("queue")

  for (const key of keys) {
    // Claim the item atomically (read + delete in one transaction), so two
    // tabs or two flushes can never upload the same report twice.
    const tx = db.transaction("queue", "readwrite")
    const item = (await tx.store.get(key)) as (QueuedRequest & { id?: number }) | undefined
    if (item) await tx.store.delete(key)
    await tx.done
    if (!item) continue

    let sent = false
    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: { "Content-Type": "application/json", ...item.headers },
        body: JSON.stringify(item.body),
      })
      // 4xx (bad data) will never succeed on retry; only keep it for network / server errors
      sent = res.ok || (res.status >= 400 && res.status < 500)
    } catch {
      sent = false   // still offline
    }
    if (!sent) {
      const { id: _id, ...rest } = item
      void _id
      await db.add("queue", rest)
      break          // server still unreachable: stop and retry later
    }
  }
}

// Replay on reconnect, and when the app opens with a network
window.addEventListener("online", () => {
  flushQueue()
})
if (navigator.onLine) setTimeout(() => { flushQueue() }, 3000)

export async function getQueueLength(): Promise<number> {
  try {
    const db = await getDB()
    return db.count("queue")
  } catch {
    dbPromise = null
    return 0
  }
}
