import { api } from "../api/client.js";

const DB_NAME = "sahayak_offline_db";
const DB_VERSION = 1;
const STORE_NAME = "sync_queue";
const LAST_SYNC_KEY = "sahayak_last_synced_at";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getQueuedActions() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function enqueueOfflineAction(action) {
  const db = await openDb();
  const item = {
    type: action.type,
    payload: action.payload,
    createdAt: new Date().toISOString()
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.add(item);
    req.onsuccess = () => resolve({ ...item, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

export async function clearQueuedActions(ids = []) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    if (!ids.length) {
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      return;
    }
    ids.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getLastSyncedAt() {
  return localStorage.getItem(LAST_SYNC_KEY) || null;
}

export function setLastSyncedAt(isoTimestamp) {
  localStorage.setItem(LAST_SYNC_KEY, isoTimestamp);
}

export async function fetchSyncState() {
  const localQueue = await getQueuedActions();
  let backendQueuedCount = 0;

  if (navigator.onLine) {
    try {
      const status = await api.getSyncStatus();
      backendQueuedCount = Number(status?.queued_count ?? status?.queuedCount ?? 0);
    } catch {
      backendQueuedCount = 0;
    }
  }

  return {
    online: navigator.onLine,
    queuedActions: localQueue,
    queuedCount: Math.max(localQueue.length, backendQueuedCount),
    lastSyncedAt: getLastSyncedAt()
  };
}

export async function syncNow() {
  const queuedActions = await getQueuedActions();
  const result = await api.postSyncBatch(queuedActions);

  const syncedCount = Number(result?.synced_count ?? result?.synced ?? 0);
  const errors = Array.isArray(result?.errors) ? result.errors : [];

  if (errors.length === 0 && queuedActions.length > 0) {
    await clearQueuedActions(queuedActions.map((a) => a.id));
  } else if (Array.isArray(result?.synced_ids) && result.synced_ids.length > 0) {
    await clearQueuedActions(result.synced_ids);
  }

  const now = new Date().toISOString();
  setLastSyncedAt(now);

  return {
    syncedCount,
    errors,
    lastSyncedAt: now
  };
}

