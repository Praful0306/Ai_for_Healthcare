import { api, clearAuthSession, getStoredLanguage, setStoredLanguage } from "../api/client.js";
import { fetchSyncState, syncNow as runSyncNow } from "../services/syncService.js";

const listeners = new Set();

export const store = {
  user: null,
  activeRole: localStorage.getItem("sahayak_active_role") || null,
  roles: [],
  authError: null,
  activePath: window.location.pathname + window.location.hash,
  language: getStoredLanguage(),
  patientsCache: [],
  searchQuery: "",
  searchResults: [],
  searchSource: null,
  notifications: [],
  unreadCount: 0,
  sync: {
    online: navigator.onLine,
    queuedCount: 0,
    queuedActions: [],
    lastSyncedAt: null,
    syncing: false,
    lastSyncResult: null
  }
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  for (const fn of listeners) fn(store);
}

export function normalizeRole(role) {
  if (!role) return null;
  const r = String(role).toLowerCase().trim();
  if (r === "asha_worker" || r === "asha worker" || r === "asha") return "asha";
  if (r === "patient") return "patient";
  if (r === "doctor") return "doctor";
  return r;
}

export function formatRoleLabel(role) {
  const norm = normalizeRole(role);
  if (norm === "asha") return "ASHA Worker";
  if (norm === "patient") return "Patient";
  if (norm === "doctor") return "Doctor";
  return role || "Guest";
}

export async function initSession() {
  try {
    const me = await api.getMe();
    store.user = me;
    store.authError = null;

    const boundRoles = Array.isArray(me?.roles) && me.roles.length
      ? me.roles.map(normalizeRole)
      : [normalizeRole(me?.role)].filter(Boolean);
    store.roles = [...new Set(boundRoles)];

    const savedRole = normalizeRole(localStorage.getItem("sahayak_active_role"));
    store.activeRole = savedRole && store.roles.includes(savedRole)
      ? savedRole
      : store.roles[0] || null;

    if (me?.preferences?.language) {
      store.language = me.preferences.language;
      setStoredLanguage(store.language);
    }
  } catch (err) {
    store.user = null;
    store.roles = [];
    store.activeRole = null;
    store.authError = err.message;
  }
  notify();
}

export function switchRole(nextRole) {
  const norm = normalizeRole(nextRole);
  if (!store.roles.includes(norm)) return;
  store.activeRole = norm;
  localStorage.setItem("sahayak_active_role", norm);
  notify();
}

export async function quickSignInRole(role) {
  const res = await fetch(`${window.__SAHAYAK_API_BASE__ ?? ""}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      firebase_uid: `local_${role}_user`,
      name: role === "asha" ? "Asha Devi" : role === "doctor" ? "Dr. Arjun" : "Ramesh",
      role,
      district: "Mysuru",
      preferred_language: store.language || "en"
    })
  });
  if (!res.ok) throw new Error(`Auth failed: ${res.status}`);
  const data = await res.json();
  if (data.access_token) {
    localStorage.setItem("sahayak_token", data.access_token);
  }
  await initSession();
  await Promise.allSettled([loadPatientsCache(), loadNotifications(), refreshSyncState()]);
}

export async function logoutUser() {
  await api.logout();
  clearAuthSession();
  store.user = null;
  store.roles = [];
  store.activeRole = null;
  notify();
  window.location.href = "/index.html";
}

export async function setLanguage(lang) {
  store.language = lang;
  setStoredLanguage(lang);
  notify();
  if (store.user) {
    await api.updateLanguagePreference(lang);
  }
}

export async function loadPatientsCache() {
  try {
    const data = await api.getPatients();
    store.patientsCache = Array.isArray(data) ? data : (data?.patients || []);
  } catch {
    store.patientsCache = [];
  }
  notify();
  return store.patientsCache;
}

export async function searchPatients(query) {
  store.searchQuery = query;
  const q = query.trim().toLowerCase();
  if (!q) {
    store.searchResults = [];
    store.searchSource = null;
    notify();
    return;
  }

  // Client-side filter against locally cached patient list
  const localMatches = store.patientsCache.filter((p) => {
    const fields = [p.name, p.phone, p.village, p.district]
      .filter(Boolean)
      .map((v) => String(v).toLowerCase());
    return fields.some((f) => f.includes(q));
  });

  if (localMatches.length > 0) {
    store.searchResults = localMatches;
    store.searchSource = "cache";
    notify();
    return;
  }

  // Fallback to backend /patient/search?q=
  try {
    const res = await api.searchPatients(query);
    store.searchResults = Array.isArray(res) ? res : (res?.patients || []);
    store.searchSource = "backend";
  } catch {
    store.searchResults = [];
    store.searchSource = "error";
  }
  notify();
}

export async function loadNotifications() {
  try {
    const res = await api.getNotifications();
    const list = Array.isArray(res) ? res : (res?.notifications || []);
    store.notifications = list;
    store.unreadCount = typeof res?.unread_count === "number"
      ? res.unread_count
      : list.filter((n) => !n.read).length;
  } catch {
    store.notifications = [];
    store.unreadCount = 0;
  }
  notify();
}

export async function refreshSyncState() {
  const s = await fetchSyncState();
  store.sync = {
    ...store.sync,
    ...s
  };
  notify();
}

export async function triggerSyncNow() {
  store.sync.syncing = true;
  notify();
  try {
    const result = await runSyncNow();
    store.sync.lastSyncResult = result;
  } catch (err) {
    store.sync.lastSyncResult = { syncedCount: 0, errors: [err.message] };
  } finally {
    store.sync.syncing = false;
    await refreshSyncState();
  }
}

export function setActivePath(path) {
  store.activePath = path;
  notify();
}

