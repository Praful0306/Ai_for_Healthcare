/**
 * Sahayak AI — Backend API client and endpoint mapping.
 * No mock data; all methods call live backend endpoints.
 */

const DEFAULT_BASE_URL = "";

export function getApiBaseUrl() {
  return window.__SAHAYAK_API_BASE__ ?? DEFAULT_BASE_URL;
}

export function getStoredLanguage() {
  return localStorage.getItem("sahayak_language") || "en";
}

export function setStoredLanguage(lang) {
  localStorage.setItem("sahayak_language", lang);
}

export function clearAuthSession() {
  localStorage.removeItem("sahayak_token");
  localStorage.removeItem("sahayak_active_role");
}

async function request(path, options = {}) {
  const baseUrl = getApiBaseUrl();
  const token = localStorage.getItem("sahayak_token");
  const language = getStoredLanguage();

  const headers = {
    "Content-Type": "application/json",
    "Accept-Language": language,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${baseUrl}${path}`, {
    credentials: "include",
    ...options,
    headers
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    const err = new Error(`API ${response.status} ${response.statusText}: ${path}`);
    err.status = response.status;
    err.body = errorBody;
    throw err;
  }

  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  // Auth
  getMe() {
    return request("/auth/me");
  },

  logout() {
    return request("/auth/logout", { method: "POST" }).catch(() => null);
  },

  updateLanguagePreference(language) {
    setStoredLanguage(language);
    return request("/auth/preferences", {
      method: "PATCH",
      body: JSON.stringify({ language })
    }).catch(() => null);
  },

  // Patients
  getPatients() {
    return request("/patient");
  },

  createPatient(payload) {
    return request("/patient", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  deletePatient(id) {
    return request(`/patient/${id}`, {
      method: "DELETE"
    });
  },

  async transcribeAudio(file, language) {
    const baseUrl = getApiBaseUrl();
    const token = localStorage.getItem("sahayak_token");
    const form = new FormData();
    form.append("file", file);
    if (language) form.append("language", language);
    const resp = await fetch(`${baseUrl}/transcribe`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form
    });
    if (!resp.ok) throw new Error(`Transcribe failed: ${resp.status}`);
    return resp.json();
  },

  searchPatients(query) {
    const q = encodeURIComponent(query.trim());
    return request(`/patient/search?q=${q}`);
  },

  // Diagnoses & Medical Reports
  getDiagnosisHistory() {
    return request("/diagnose/history");
  },

  runDiagnosis(payload) {
    return request("/diagnose", {
      method: "POST",
      body: JSON.stringify({ ...payload, language: getStoredLanguage() })
    });
  },

  async extractReportFile(file, patientId) {
    const baseUrl = getApiBaseUrl();
    const token = localStorage.getItem("sahayak_token");
    const form = new FormData();
    form.append("file", file);
    form.append("patient_id", String(patientId));
    const resp = await fetch(`${baseUrl}/diagnose/extract-file`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form
    });
    if (!resp.ok) throw new Error(`Upload failed: ${resp.status}`);
    return resp.json();
  },

  synthesizeTts(payload) {
    return request("/tts", {
      method: "POST",
      body: JSON.stringify({ ...payload, language: getStoredLanguage() })
    });
  },

  // Analytics / KPIs / Heatmap
  getAnalyticsStats(role) {
    const query = role ? `?role=${encodeURIComponent(role)}` : "";
    return request(`/analytics/stats${query}`);
  },

  getHeatmap(windowDays = 30) {
    return request(`/analytics/heatmap?window_days=${windowDays}`);
  },

  // ASHA Proactive Briefing
  getProactiveBriefing() {
    return request("/agent/proactive");
  },

  // Appointments
  getAppointments() {
    return request("/appointments");
  },

  createAppointment(payload) {
    return request("/appointments", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  updateAppointment(id, payload) {
    return request(`/appointments/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  // Referrals
  createReferral(payload) {
    return request("/referral", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  // HMIS Report (ASHA)
  getHmisReport() {
    return request("/reports/hmis");
  },

  // Notifications
  getNotifications() {
    return request("/notifications");
  },

  // Offline Sync
  getSyncStatus() {
    return request("/sync/status");
  },

  postSyncBatch(actions) {
    return request("/sync", {
      method: "POST",
      body: JSON.stringify({ actions })
    });
  },

  // Patient Share Code & Doctor Access
  generateShareCode(payload) {
    return request("/share-code", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  toggleShareCode(active) {
    return request("/patient/share-code", {
      method: "PATCH",
      body: JSON.stringify({ active })
    });
  },

  regenerateShareCode() {
    return request("/patient/share-code/regenerate", {
      method: "POST"
    });
  },

  accessPatientByShareCode(shareCode) {
    return request("/doctor/access-patient", {
      method: "POST",
      body: JSON.stringify({ share_code: shareCode })
    });
  }
};

