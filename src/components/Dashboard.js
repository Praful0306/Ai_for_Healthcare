import { api } from "../api/client.js";
import { enqueueOfflineAction } from "../services/syncService.js";
import {
  formatRoleLabel,
  quickSignInRole,
  refreshSyncState,
  store,
  subscribe,
  triggerSyncNow
} from "../state/store.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function riskBadge(risk) {
  const r = String(risk || "LOW").toUpperCase();
  const cls = r === "HIGH" ? "badge-high" : r === "MODERATE" ? "badge-moderate" : "badge-low";
  return `<span class="badge ${cls}">${escapeHtml(r)}</span>`;
}

function renderKpiRow(items) {
  return `
    <section data-widget="kpi-row" aria-label="Key Performance Indicators">
      <dl>
        ${items.map(([label, value]) => `
          <div>
            <dt>${escapeHtml(label)}</dt>
            <dd>${escapeHtml(value ?? "—")}</dd>
          </div>
        `).join("")}
      </dl>
    </section>
  `;
}

function renderDiagnosisDrawer(patients, state) {
  const res = state.diagnosisResult;
  return `
    <div class="drawer-panel">
      <h3>Voice &amp; Symptom Diagnosis (4-Tier LLM + 12 ICMR Protocols)</h3>
      <form data-form="run-diagnosis">
        <div class="form-grid">
          <div class="form-field">
            <label for="diag-patient">Patient</label>
            <select id="diag-patient" name="patient_id">
              <option value="">Walk-in / Unregistered</option>
              ${patients.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.village || p.district || "")})</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label for="diag-spo2">SpO2 (%)</label>
            <input id="diag-spo2" name="spo2" type="number" placeholder="e.g. 97" />
          </div>
          <div class="form-field">
            <label for="diag-temp">Temp (°F)</label>
            <input id="diag-temp" name="temp" type="number" step="0.1" placeholder="e.g. 101.4" />
          </div>
        </div>
        <div class="form-field" style="margin-top:0.75rem;">
          <label for="diag-text">Symptoms (${escapeHtml(store.language.toUpperCase())})</label>
          <textarea id="diag-text" name="transcription" rows="2" placeholder="Describe symptoms or click Speak Symptoms..." required>${escapeHtml(state.voiceTranscript || "")}</textarea>
        </div>
        <div class="action-bar" style="margin-top:0.75rem;">
          <button type="button" data-action="mic-dictate">${state.listening ? "Listening..." : "Speak Symptoms (Mic)"}</button>
          <button type="submit" class="btn-primary">${state.busy ? "Analyzing..." : "Run ICMR Diagnosis"}</button>
        </div>
      </form>
      ${res ? `
        <div class="${res.refer_to_hospital ? "alert-box" : "drawer-panel"}">
          <p><strong>${escapeHtml(res.disease_name)}</strong> — ${riskBadge(res.risk_level)} (${escapeHtml(res.confidence_pct)}% confidence | ${escapeHtml(res.llm_tier)})</p>
          <p>${escapeHtml(res.clinical_summary)}</p>
          ${res.refer_to_hospital ? `<p><strong>HOSPITAL REFERRAL REQUIRED</strong></p>` : ""}
          ${res.community_alert ? `<p><strong>${escapeHtml(res.community_alert)}</strong></p>` : ""}
          <p><strong>Warning signs:</strong> ${escapeHtml((res.warning_signs || []).join(" • "))}</p>
          <p><strong>Recommendations:</strong> ${escapeHtml((res.recommendations || []).join(" • "))}</p>
          <p><strong>ICMR Sources:</strong> ${escapeHtml((res.sources || []).join(", "))}</p>
          <div class="action-bar">
            <button type="button" data-action="speak-tts">Speak Result (TTS)</button>
            ${state.ttsInfo ? `<span>Audio ready: ${escapeHtml(state.ttsInfo.filename)} (${escapeHtml(state.ttsInfo.engine)})</span>` : ""}
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

function renderUploadReportDrawer(patients, state) {
  const res = state.uploadResult;
  return `
    <div class="drawer-panel">
      <h3>Upload Medical Report (2-Stage AI Vitals Extraction)</h3>
      <form data-form="upload-report">
        <div class="form-grid">
          <div class="form-field">
            <label for="up-patient">Patient</label>
            <select id="up-patient" name="patient_id" required>
              ${patients.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label for="up-file">PDF or Image Report</label>
            <input id="up-file" name="file" type="file" accept=".pdf,image/*,.txt" required />
          </div>
        </div>
        <div class="action-bar" style="margin-top:0.75rem;">
          <button type="submit" class="btn-primary">${state.busy ? "Extracting..." : "Extract Vitals & Save"}</button>
        </div>
      </form>
      ${res ? `
        <div class="drawer-panel">
          <p><strong>Extraction Complete</strong> — ${riskBadge(res.risk_level)} | Fields filled: ${escapeHtml(res.completion_pct)}%</p>
          <p>${escapeHtml(res.clinical_summary)}</p>
        </div>
      ` : ""}
    </div>
  `;
}

function renderAshaDashboard(data, state) {
  const stats = data.stats || {};
  const patients = (data.patients || []).slice(0, 10);
  const proactive = data.proactive || {};
  const heatmap = data.heatmap?.districts || [];
  const badges = Array.isArray(stats.badges_earned) ? stats.badges_earned : [];
  const impactScore = Number(stats.impact_score ?? 0);
  const nextThreshold = Number(stats.next_badge_threshold ?? 100);
  const progressPct = Math.min(100, Math.round((impactScore / Math.max(1, nextThreshold)) * 100));

  const kpis = [
    ["Patients (This Month)", stats.patients_registered_month ?? patients.length],
    ["Diagnoses Today", stats.diagnoses_today ?? 0],
    ["High-Risk Patients", stats.high_risk_count ?? 0],
    ["Follow-ups Due Today", stats.follow_ups_due_today ?? 0],
    ["Outbreak Alerts", stats.outbreak_alerts_count ?? 0],
    ["Current Streak (Days)", stats.current_streak ?? 0],
    ["Impact Score", impactScore],
    ["Badges Earned", stats.badges_earned_count ?? badges.length]
  ];

  const proactiveGroups = [
    ["Overdue Follow-ups", proactive.overdue_follow_ups || []],
    ["High-Risk Alerts", proactive.high_risk_patients || []],
    ["ANC / Immunization Due", proactive.upcoming_anc_immunization || []],
    ["District Outbreaks", proactive.outbreak_alerts || []]
  ];

  return `
    <section class="voice-spotlight">
      <div class="action-bar" style="justify-content:space-between;">
        <div>
          <span class="rail-section-label">1-Click Voice &amp; ICMR Triage</span>
          <h2 style="border:0;padding:0;margin:0;">Instant Symptom Check</h2>
        </div>
        <button type="button" class="btn-primary" data-open-drawer="diagnose">${state.activeDrawer === "diagnose" ? "Close Voice Triage" : "Open Voice Triage"}</button>
      </div>
      <div class="chip-row">
        <button type="button" class="chip-btn" data-symptom-chip="High fever with chills and rigors">Fever + Chills (Malaria)</button>
        <button type="button" class="chip-btn" data-symptom-chip="Persistent cough for 2 weeks with night sweats">Cough &gt; 2 Weeks (TB)</button>
        <button type="button" class="chip-btn" data-symptom-chip="High fever, severe eye pain, joint pain and rash">Eye Pain + Rash (Dengue)</button>
        <button type="button" class="chip-btn" data-symptom-chip="Pregnancy with severe headache, blurred vision and swelling">Maternal Danger Signs</button>
      </div>
    </section>

    ${renderKpiRow(kpis)}

    <section data-widget="quick-actions">
      <h2>ASHA Field Command</h2>
      <div class="action-bar">
        <button type="button" class="${state.activeDrawer === "diagnose" ? "active-drawer" : ""}" data-open-drawer="diagnose">Voice Diagnosis</button>
        <button type="button" class="${state.activeDrawer === "register" ? "active-drawer" : ""}" data-open-drawer="register">Register Patient</button>
        <button type="button" class="${state.activeDrawer === "assign-code" ? "active-drawer" : ""}" data-open-drawer="assign-code">Issue Doctor Code</button>
        <button type="button" class="${state.activeDrawer === "upload" ? "active-drawer" : ""}" data-open-drawer="upload">Upload Report</button>
        <button type="button" data-quick-action="generate-hmis">Generate HMIS Report</button>
        <button type="button" data-quick-action="sync-offline">Sync Offline Data (${store.sync.queuedCount})</button>
      </div>

      ${state.issuedCodeInfo ? `
        <div class="drawer-panel">
          <p><strong>Unique Code for ${escapeHtml(state.issuedCodeInfo.patient_name)}:</strong></p>
          <div class="share-code-box">${escapeHtml(state.issuedCodeInfo.share_code)}</div>
          <p>${state.issuedCodeInfo.assigned_doctor ? `Directly assigned to <strong>${escapeHtml(state.issuedCodeInfo.assigned_doctor)}</strong>.` : "Give this code to the patient so any Doctor can unlock their record."}</p>
        </div>
      ` : ""}

      ${state.activeDrawer === "assign-code" ? `
        <div class="drawer-panel">
          <h3>Give Unique Code to Patient / Assign to Doctor</h3>
          <form data-form="asha-issue-code">
            <div class="form-grid">
              <div class="form-field">
                <label>Patient</label>
                <select name="patient_id" required>
                  ${(data.patients || []).map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.share_code || "")})</option>`).join("")}
                </select>
              </div>
              <div class="form-field">
                <label>Doctor ID (Optional, e.g. DOC-007)</label>
                <input name="doctor_code" placeholder="Leave blank or enter DOC-007" />
              </div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <button type="submit" class="btn-primary">Generate &amp; Assign Code</button>
            </div>
          </form>
        </div>
      ` : ""}

      ${state.activeDrawer === "diagnose" ? renderDiagnosisDrawer(data.patients || [], state) : ""}

      ${state.activeDrawer === "register" ? `
        <div class="drawer-panel">
          <h3>Register New Patient</h3>
          <form data-form="register-patient">
            <div class="form-grid">
              <div class="form-field"><label>Name</label><input name="name" required placeholder="Full name" /></div>
              <div class="form-field"><label>Age</label><input name="age" type="number" min="0" max="150" required placeholder="32" /></div>
              <div class="form-field">
                <label>Gender</label>
                <select name="gender"><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select>
              </div>
              <div class="form-field"><label>Phone</label><input name="phone" placeholder="9876543210" /></div>
              <div class="form-field"><label>Village</label><input name="village" placeholder="Nanjangud" /></div>
              <div class="form-field"><label>District</label><input name="district" value="${escapeHtml(store.user?.district || "Mysuru")}" /></div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <label><input type="checkbox" name="is_pregnant" /> Pregnant (ANC tracking)</label>
              <button type="submit" class="btn-primary">Save Patient</button>
            </div>
          </form>
        </div>
      ` : ""}

      ${state.activeDrawer === "upload" ? renderUploadReportDrawer(data.patients || [], state) : ""}

      ${state.hmisReport ? `
        <div class="drawer-panel">
          <h3>HMIS Monthly Government Report (${escapeHtml(state.hmisReport.report_period)})</h3>
          <pre>${escapeHtml(JSON.stringify(state.hmisReport, null, 2))}</pre>
        </div>
      ` : ""}
    </section>

    <div class="bento-grid cols-2-1">
      <div class="bento-col">
        <section data-widget="recent-patients">
          <h2>Recent Patients <span>${patients.length} shown</span></h2>
          <div class="table-wrap">
            ${patients.length ? `
              <table>
                <thead>
                  <tr><th>Name</th><th>Age</th><th>Village</th><th>Unique Code</th><th>Last Visit</th><th>Risk</th></tr>
                </thead>
                <tbody>
                  ${patients.map((p) => `
                    <tr>
                      <td><strong>${escapeHtml(p.name)}</strong></td>
                      <td>${escapeHtml(p.age ?? "—")}</td>
                      <td>${escapeHtml(p.village ?? "—")}</td>
                      <td><strong>${escapeHtml(p.share_code ?? "—")}</strong></td>
                      <td>${escapeHtml((p.last_visit || "").slice(0, 10) || "—")}</td>
                      <td>${riskBadge(p.risk_level)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No patients registered yet. Click "Register Patient" above to add one.</p>`}
          </div>
        </section>

        <section data-widget="outbreak-heatmap">
          <h2>District Outbreak Radar</h2>
          ${heatmap.length ? `
            <table>
              <thead><tr><th>District</th><th>Cases</th><th>Top Diseases</th><th>Status</th></tr></thead>
              <tbody>
                ${heatmap.map((d) => `
                  <tr>
                    <td><strong>${escapeHtml(d.district)}</strong></td>
                    <td>${escapeHtml(d.total_cases)}</td>
                    <td>${escapeHtml(Object.entries(d.diseases || {}).map(([k, v]) => `${k}: ${v}`).join(", "))}</td>
                    <td>${d.community_alert ? `<span class="badge badge-high">Epidemic Alert</span>` : `<span class="badge badge-low">Normal</span>`}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          ` : `<p>No district outbreak data recorded yet.</p>`}
        </section>
      </div>

      <div class="bento-col">
        <section data-widget="proactive-briefing">
          <h2>Proactive AI Briefing</h2>
          ${proactiveGroups.map(([title, list]) => `
            <div>
              <h3>${escapeHtml(title)} (${list.length})</h3>
              ${list.length ? `
                <ul>
                  ${list.map((item) => `<li>${escapeHtml(item.summary || item.district || JSON.stringify(item))}</li>`).join("")}
                </ul>
              ` : `<p>All clear</p>`}
            </div>
          `).join("")}
        </section>

        <section data-widget="gamification">
          <h2>ASHA Impact &amp; Streaks</h2>
          <dl>
            <div><dt>Streak</dt><dd>${escapeHtml(stats.current_streak ?? 0)}d</dd></div>
            <div><dt>Impact Score</dt><dd>${escapeHtml(impactScore)}</dd></div>
            <div><dt>Next Badge</dt><dd>${escapeHtml(nextThreshold)}</dd></div>
          </dl>
          <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
          <h3>Badges Earned (${badges.length})</h3>
          ${badges.length ? `<ul>${badges.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : `<p>Complete diagnoses &amp; registrations to unlock badges.</p>`}
        </section>
      </div>
    </div>
  `;
}

function renderPatientDashboard(data, state) {
  const stats = data.stats || {};
  const patient = (data.patients || [])[0] || {};
  const vitals = stats.vitals_trend || patient.vitals_trend || {};
  const reports = stats.recent_reports || patient.recent_reports || data.diagnoses || [];
  const appointments = (data.appointments || []).slice(0, 3);
  const shareCode = stats.share_code || { code: patient.share_code, active: patient.share_code_active, accessed_by: [] };
  const accessLog = Array.isArray(shareCode.accessed_by) ? shareCode.accessed_by : [];

  const kpis = [
    ["Health Score (0-100)", stats.health_score ?? 82],
    ["Risk Level", stats.risk_level ?? patient.risk_level ?? "LOW"],
    ["Last Report Date", stats.last_report_date ?? (reports[0]?.created_at || "").slice(0, 10) ?? "—"],
    ["Upcoming Appointment", appointments[0]?.slot_time || "None"],
    ["Medications Due Today", stats.medications_due_today ?? 0],
    ["Share-Code Status", shareCode.active ? "Active" : "Inactive"]
  ];

  const vitalRows = [
    ["Blood Pressure (BP)", vitals.bp?.latest, vitals.bp?.delta],
    ["Heart Rate (HR)", vitals.hr?.latest, vitals.hr?.delta],
    ["Temperature", vitals.temperature?.latest, vitals.temperature?.delta],
    ["SpO2", vitals.spo2?.latest, vitals.spo2?.delta],
    ["Weight", vitals.weight?.latest, vitals.weight?.delta]
  ];

  return `
    <section class="voice-spotlight">
      <div class="action-bar" style="justify-content:space-between;">
        <div>
          <span class="rail-section-label">1-Click Voice &amp; ICMR Triage</span>
          <h2 style="border:0;padding:0;margin:0;">Instant Symptom Check</h2>
        </div>
        <button type="button" class="btn-primary" data-open-drawer="diagnose">${state.activeDrawer === "diagnose" ? "Close Voice Triage" : "Open Voice Triage"}</button>
      </div>
      <div class="chip-row">
        <button type="button" class="chip-btn" data-symptom-chip="High fever with chills and rigors">Fever + Chills (Malaria)</button>
        <button type="button" class="chip-btn" data-symptom-chip="Persistent cough for 2 weeks with night sweats">Cough &gt; 2 Weeks (TB)</button>
        <button type="button" class="chip-btn" data-symptom-chip="High fever, severe eye pain, joint pain and rash">Eye Pain + Rash (Dengue)</button>
        <button type="button" class="chip-btn" data-symptom-chip="Pregnancy with severe headache, blurred vision and swelling">Maternal Danger Signs</button>
      </div>
    </section>

    ${renderKpiRow(kpis)}

    <section data-widget="quick-actions">
      <h2>Patient Self-Care Actions</h2>
      <div class="action-bar">
        <button type="button" class="${state.activeDrawer === "upload" ? "active-drawer" : ""}" data-open-drawer="upload">Upload Medical Report</button>
        <button type="button" class="${state.activeDrawer === "diagnose" ? "active-drawer" : ""}" data-open-drawer="diagnose">Voice Diagnosis</button>
        <button type="button" class="${state.activeDrawer === "book" ? "active-drawer" : ""}" data-open-drawer="book">Book Voice Appointment</button>
      </div>

      ${state.activeDrawer === "upload" ? renderUploadReportDrawer(data.patients || [], state) : ""}
      ${state.activeDrawer === "diagnose" ? renderDiagnosisDrawer(data.patients || [], state) : ""}

      ${state.activeDrawer === "book" ? `
        <div class="drawer-panel">
          <h3>Book Appointment (Voice / Web)</h3>
          <form data-form="book-appointment">
            <div class="form-grid">
              <div class="form-field"><label>Slot Time</label><input name="slot_time" type="datetime-local" required /></div>
              <div class="form-field"><label>Visit Type</label><input name="visit_type" value="consultation" /></div>
              <div class="form-field"><label>Channel</label><select name="booking_channel"><option value="voice">Voice</option><option value="web">Web</option></select></div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <button type="submit" class="btn-primary">Confirm Booking</button>
            </div>
          </form>
        </div>
      ` : ""}
    </section>

    <div class="bento-grid cols-2-1">
      <div class="bento-col">
        <section data-widget="vitals-trend">
          <h2>Vitals Trend Summary</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Vital</th><th>Latest Reading</th><th>Delta vs Previous</th></tr></thead>
              <tbody>
                ${vitalRows.map(([l, v, d]) => `<tr><td>${escapeHtml(l)}</td><td>${escapeHtml(v ?? "—")}</td><td>${escapeHtml(d ?? "—")}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </section>

        <section data-widget="recent-reports">
          <h2>Recent Reports &amp; Diagnoses</h2>
          <div class="table-wrap">
            ${reports.length ? `
              <table>
                <thead><tr><th>Title / Diagnosis</th><th>Type</th><th>Date</th><th>AI-Extracted</th><th>Risk</th></tr></thead>
                <tbody>
                  ${reports.map((r) => `
                    <tr>
                      <td>${escapeHtml(r.title || r.diagnosis || "Report")}</td>
                      <td>${escapeHtml(r.type || r.disease_name || "—")}</td>
                      <td>${escapeHtml((r.date || r.created_at || "").slice(0, 10) || "—")}</td>
                      <td>${r.is_ai_extracted || r.ai_extracted ? "Yes" : "No"}</td>
                      <td>${riskBadge(r.risk_level)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No reports uploaded yet.</p>`}
          </div>
        </section>
      </div>

      <div class="bento-col">
        <section data-widget="share-code">
          <h2>Doctor Access Share Code</h2>
          <div class="share-code-box">${escapeHtml(shareCode.code || "NO CODE")}</div>
          <p>Status: <strong>${shareCode.active ? "Active" : "Inactive"}</strong></p>
          <div class="action-bar">
            <button type="button" data-quick-action="toggle-share-code" data-next-active="${shareCode.active ? "false" : "true"}">
              ${shareCode.active ? "Deactivate" : "Activate"}
            </button>
            <button type="button" class="btn-primary" data-quick-action="regenerate-share-code">Regenerate Code</button>
          </div>
          <h3>Doctors Who Have Accessed</h3>
          ${accessLog.length ? `<ul>${accessLog.map((d) => `<li>${escapeHtml(d.doctor_name || d.name)} — ${escapeHtml(d.access_date || d.accessed_at)}</li>`).join("")}</ul>` : `<p>No doctor access recorded yet.</p>`}
        </section>

        <section data-widget="appointments">
          <h2>Upcoming Appointments (Next 3)</h2>
          ${appointments.length ? `
            <ul>
              ${appointments.map((a) => `
                <li>
                  <strong>${escapeHtml(a.visit_type || "Consultation")}</strong> — ${escapeHtml(a.slot_time)}
                  <span class="badge badge-moderate">${escapeHtml(a.status)}</span>
                </li>
              `).join("")}
            </ul>
          ` : `<p>No upcoming appointments.</p>`}
        </section>
      </div>
    </div>
  `;
}

function renderDoctorDashboard(data, state) {
  const stats = data.stats || {};
  const patients = data.patients || [];
  const appointments = data.appointments || [];
  const outbreakAlerts = (data.heatmap?.districts || []).filter((d) => d.community_alert);

  const kpis = [
    ["Accessible Patients", stats.total_accessible_patients ?? patients.length],
    ["High-Risk Alerts", stats.high_risk_alerts ?? 0],
    ["Today's Appointments", stats.todays_appointments ?? appointments.length],
    ["Pending Referrals", stats.pending_referral_requests ?? 0],
    ["Unreviewed Reports", stats.unreviewed_reports ?? 0]
  ];

  return `
    <section class="voice-spotlight">
      <div class="action-bar" style="justify-content:space-between;">
        <div>
          <span class="rail-section-label">1-Click Voice &amp; ICMR Triage</span>
          <h2 style="border:0;padding:0;margin:0;">Instant Symptom Check</h2>
        </div>
        <button type="button" class="btn-primary" data-open-drawer="diagnose">${state.activeDrawer === "diagnose" ? "Close Voice Triage" : "Open Voice Triage"}</button>
      </div>
      <div class="chip-row">
        <button type="button" class="chip-btn" data-symptom-chip="High fever with chills and rigors">Fever + Chills (Malaria)</button>
        <button type="button" class="chip-btn" data-symptom-chip="Persistent cough for 2 weeks with night sweats">Cough &gt; 2 Weeks (TB)</button>
        <button type="button" class="chip-btn" data-symptom-chip="High fever, severe eye pain, joint pain and rash">Eye Pain + Rash (Dengue)</button>
        <button type="button" class="chip-btn" data-symptom-chip="Pregnancy with severe headache, blurred vision and swelling">Maternal Danger Signs</button>
      </div>
    </section>

    ${renderKpiRow(kpis)}

    <section data-widget="quick-actions">
      <h2>Doctor Clinical Actions</h2>
      <div class="action-bar">
        <form data-form="access-patient" style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">
          <input id="doctor-share-code-input" type="text" placeholder="Enter patient share code" required />
          <button type="submit" class="btn-primary">Unlock Patient Record</button>
        </form>
        <button type="button" class="${state.activeDrawer === "referral" ? "active-drawer" : ""}" data-open-drawer="referral">Generate Referral PDF</button>
      </div>
      ${state.accessMessage ? `<p>${escapeHtml(state.accessMessage)}</p>` : ""}

      ${state.activeDrawer === "referral" ? `
        <div class="drawer-panel">
          <h3>Generate PDF Referral Letter</h3>
          <form data-form="create-referral">
            <div class="form-grid">
              <div class="form-field">
                <label>Patient</label>
                <select name="patient_id" required>
                  ${patients.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-field"><label>Diagnosis</label><input name="diagnosis" required placeholder="e.g. Severe Dengue" /></div>
              <div class="form-field"><label>Referred To</label><input name="referred_to" required placeholder="District Hospital / CHC" /></div>
              <div class="form-field"><label>Recommendations</label><input name="recommendations" placeholder="Immediate platelet check, IV fluids" /></div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <button type="submit" class="btn-primary">Generate Referral PDF</button>
              ${state.referralResult ? `<a href="${escapeHtml(state.referralResult.download_url)}" target="_blank">Download Referral PDF (#${escapeHtml(state.referralResult.referral_id)})</a>` : ""}
            </div>
          </form>
        </div>
      ` : ""}
    </section>

    <div class="bento-grid cols-2-1">
      <div class="bento-col">
        <section data-widget="patient-grid-summary">
          <h2>Accessible Patient Grid (${patients.length})</h2>
          <div class="table-wrap">
            ${patients.length ? `
              <table>
                <thead><tr><th>Name</th><th>Age</th><th>Risk Level</th><th>Last Report</th><th>Attention</th></tr></thead>
                <tbody>
                  ${patients.map((p) => `
                    <tr>
                      <td><strong>${escapeHtml(p.name)}</strong></td>
                      <td>${escapeHtml(p.age ?? "—")}</td>
                      <td>${riskBadge(p.risk_level)}</td>
                      <td>${escapeHtml((p.last_report_date || p.last_visit || "").slice(0, 10) || "—")}</td>
                      <td>${p.urgent_attention ? `<span class="badge badge-high">URGENT</span>` : `<span class="badge badge-low">Normal</span>`}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No unlocked patients yet. Enter a patient's share code above to unlock their record.</p>`}
          </div>
        </section>

        <section data-widget="appointments-today">
          <h2>Appointments Today</h2>
          <div class="table-wrap">
            ${appointments.length ? `
              <table>
                <thead><tr><th>Time</th><th>Patient ID</th><th>Visit Type</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${appointments.map((a) => `
                    <tr>
                      <td>${escapeHtml(a.slot_time)}</td>
                      <td>#${escapeHtml(a.patient_id)}</td>
                      <td>${escapeHtml(a.visit_type)}</td>
                      <td><span class="badge badge-moderate">${escapeHtml(a.status)}</span></td>
                      <td>
                        <button type="button" data-appt-status="confirmed" data-appt-id="${escapeHtml(a.id)}">Confirm</button>
                        <button type="button" data-appt-status="completed" data-appt-id="${escapeHtml(a.id)}">Complete</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No appointments scheduled.</p>`}
          </div>
        </section>
      </div>

      <div class="bento-col">
        <section data-widget="outbreak-alerts">
          <h2>District Outbreak Alerts</h2>
          ${outbreakAlerts.length ? `
            <ul>
              ${outbreakAlerts.map((d) => `
                <li>
                  <strong>${escapeHtml(d.district)}</strong> —
                  <span class="badge badge-high">${escapeHtml((d.epidemic_diseases || []).join(", "))}</span>
                  (${escapeHtml(d.total_cases)} cases)
                </li>
              `).join("")}
            </ul>
          ` : `<p>No active epidemic spikes affecting your patient base.</p>`}
        </section>
      </div>
    </div>
  `;
}

export function mountDashboard(container, { onNavigate } = {}) {
  let dashboardData = {
    stats: null,
    patients: [],
    diagnoses: [],
    appointments: [],
    proactive: null,
    heatmap: null
  };
  let loading = false;
  let error = null;
  let loadedRole = null;

  const uiState = {
    activeDrawer: null,
    busy: false,
    listening: false,
    voiceTranscript: "",
    diagnosisResult: null,
    ttsInfo: null,
    uploadResult: null,
    hmisReport: null,
    accessMessage: null,
    referralResult: null,
    issuedCodeInfo: null
  };

  async function fetchRoleData(role) {
    if (!role) return;
    loading = true;
    error = null;
    loadedRole = role;
    render();

    try {
      const requests = [
        api.getAnalyticsStats(role),
        api.getPatients(),
        api.getDiagnosisHistory(),
        api.getAppointments(),
        api.getHeatmap(30)
      ];
      if (role === "asha") requests.push(api.getProactiveBriefing());

      const [stats, patientsRes, diagnosesRes, appointmentsRes, heatmapRes, proactiveRes] =
        await Promise.allSettled(requests);

      dashboardData = {
        stats: stats.status === "fulfilled" ? stats.value : null,
        patients: patientsRes.status === "fulfilled"
          ? (Array.isArray(patientsRes.value) ? patientsRes.value : (patientsRes.value?.patients || []))
          : [],
        diagnoses: diagnosesRes.status === "fulfilled"
          ? (Array.isArray(diagnosesRes.value) ? diagnosesRes.value : (diagnosesRes.value?.history || []))
          : [],
        appointments: appointmentsRes.status === "fulfilled"
          ? (Array.isArray(appointmentsRes.value) ? appointmentsRes.value : (appointmentsRes.value?.appointments || []))
          : [],
        heatmap: heatmapRes.status === "fulfilled" ? heatmapRes.value : null,
        proactive: proactiveRes && proactiveRes.status === "fulfilled" ? proactiveRes.value : null
      };
    } catch (err) {
      error = err.message;
    } finally {
      loading = false;
      render();
    }
  }

  function render() {
    const user = store.user;
    const role = store.activeRole;
    const roleLabel = formatRoleLabel(role);

    if (role && role !== loadedRole && !loading) {
      fetchRoleData(role);
    }

    let bodyHtml = "";
    if (!user) {
      bodyHtml = `
        <section data-widget="auth-select">
          <h2>Select Role Session</h2>
          <p>${store.authError ? escapeHtml(store.authError) : "Choose a role to sign in via /auth/register and load live clinical data."}</p>
          <div class="action-bar">
            <button type="button" class="btn-primary" data-quick-signin="asha">Sign in as ASHA Worker</button>
            <button type="button" class="btn-primary" data-quick-signin="patient">Sign in as Patient</button>
            <button type="button" class="btn-primary" data-quick-signin="doctor">Sign in as Doctor</button>
          </div>
        </section>
      `;
    } else if (loading) {
      bodyHtml = `<section data-widget="loading"><p>Loading ${escapeHtml(roleLabel)} dashboard...</p></section>`;
    } else if (error) {
      bodyHtml = `<section data-widget="error"><p>Error loading dashboard: ${escapeHtml(error)}</p></section>`;
    } else if (role === "asha") {
      bodyHtml = renderAshaDashboard(dashboardData, uiState);
    } else if (role === "patient") {
      bodyHtml = renderPatientDashboard(dashboardData, uiState);
    } else if (role === "doctor") {
      bodyHtml = renderDoctorDashboard(dashboardData, uiState);
    }

    container.innerHTML = `
      <main data-component="dashboard" data-role="${escapeHtml(role || "none")}">
        <section data-slot="dashboard-shell">
          <div class="shell-title-wrap">
            <h1>Dashboard — <span class="role-outline">${escapeHtml(roleLabel)}</span></h1>
            <div class="shell-meta">
              <span>Hello, <strong>${escapeHtml(user?.name || "Guest")}</strong></span>
              <span>Last synced: ${escapeHtml(store.sync.lastSyncedAt || "Never")}</span>
            </div>
          </div>
        </section>
        ${bodyHtml}
      </main>
    `;

    bindEvents();
  }

  function bindEvents() {
    container.querySelectorAll("[data-quick-signin]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetRole = btn.getAttribute("data-quick-signin");
        loadedRole = null;
        uiState.activeDrawer = null;
        await quickSignInRole(targetRole);
      });
    });

    container.querySelectorAll("[data-symptom-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.voiceTranscript = btn.getAttribute("data-symptom-chip") || "";
        uiState.activeDrawer = "diagnose";
        render();
      });
    });

    container.querySelectorAll("[data-open-drawer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-open-drawer");
        uiState.activeDrawer = uiState.activeDrawer === name ? null : name;
        render();
      });
    });

    container.querySelectorAll("[data-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const route = btn.getAttribute("data-route");
        window.location.hash = route;
        if (onNavigate) onNavigate(route);
      });
    });

    // Mic Dictation (Web Speech API)
    const micBtn = container.querySelector('[data-action="mic-dictate"]');
    if (micBtn) {
      micBtn.addEventListener("click", () => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
          alert("Browser SpeechRecognition is not available; please type symptoms directly.");
          return;
        }
        const rec = new SR();
        rec.lang = store.language === "kn" ? "kn-IN" : store.language === "hi" ? "hi-IN" : "en-IN";
        uiState.listening = true;
        render();
        rec.onresult = (ev) => {
          uiState.voiceTranscript = ev.results[0][0].transcript;
          uiState.listening = false;
          render();
        };
        rec.onerror = () => { uiState.listening = false; render(); };
        rec.start();
      });
    }

    // Run Diagnosis
    const diagForm = container.querySelector('form[data-form="run-diagnosis"]');
    if (diagForm) {
      diagForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(diagForm);
        const payload = {
          transcription: String(fd.get("transcription") || ""),
          patient_id: fd.get("patient_id") ? Number(fd.get("patient_id")) : null,
          language: store.language,
          vitals: {
            spo2: fd.get("spo2") ? Number(fd.get("spo2")) : undefined,
            temp: fd.get("temp") ? Number(fd.get("temp")) : undefined
          }
        };
        uiState.busy = true;
        uiState.ttsInfo = null;
        render();
        try {
          if (!navigator.onLine) {
            await enqueueOfflineAction({ type: "diagnose", payload });
            await refreshSyncState();
          } else {
            uiState.diagnosisResult = await api.runDiagnosis(payload);
            await fetchRoleData(store.activeRole);
          }
        } finally {
          uiState.busy = false;
          render();
        }
      });
    }

    // Speak TTS
    const ttsBtn = container.querySelector('[data-action="speak-tts"]');
    if (ttsBtn && uiState.diagnosisResult) {
      ttsBtn.addEventListener("click", async () => {
        uiState.ttsInfo = await api.synthesizeTts({
          text: uiState.diagnosisResult.clinical_summary,
          language: store.language
        });
        render();
      });
    }

    // ASHA Issue Unique Doctor-Assignment Code
    const issueForm = container.querySelector('form[data-form="asha-issue-code"]');
    if (issueForm) {
      issueForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(issueForm);
        uiState.issuedCodeInfo = await api.generateShareCode({
          patient_id: Number(fd.get("patient_id")),
          doctor_code: String(fd.get("doctor_code") || "").trim() || null
        });
        uiState.activeDrawer = null;
        await fetchRoleData(store.activeRole);
      });
    }

    // Register Patient
    const regForm = container.querySelector('form[data-form="register-patient"]');
    if (regForm) {
      regForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(regForm);
        const payload = {
          name: String(fd.get("name")),
          age: Number(fd.get("age")),
          gender: String(fd.get("gender")),
          phone: String(fd.get("phone") || "") || null,
          village: String(fd.get("village") || "") || null,
          district: String(fd.get("district") || "") || null,
          is_pregnant: fd.get("is_pregnant") === "on"
        };
        if (!navigator.onLine) {
          await enqueueOfflineAction({ type: "create_patient", payload });
          await refreshSyncState();
        } else {
          const created = await api.createPatient(payload);
          uiState.issuedCodeInfo = {
            patient_name: created.name,
            share_code: created.share_code,
            assigned_doctor: null
          };
          uiState.activeDrawer = null;
          await fetchRoleData(store.activeRole);
        }
      });
    }

    // Upload Report
    const upForm = container.querySelector('form[data-form="upload-report"]');
    if (upForm) {
      upForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(upForm);
        const file = fd.get("file");
        const pid = fd.get("patient_id");
        if (!file || !pid) return;
        uiState.busy = true;
        render();
        try {
          uiState.uploadResult = await api.extractReportFile(file, pid);
          await fetchRoleData(store.activeRole);
        } finally {
          uiState.busy = false;
          render();
        }
      });
    }

    // Book Appointment
    const bookForm = container.querySelector('form[data-form="book-appointment"]');
    if (bookForm) {
      bookForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(bookForm);
        let pid = dashboardData.patients[0]?.id;
        if (!pid) {
          const created = await api.createPatient({
            name: store.user?.name || "Patient",
            age: 30,
            gender: "other",
            district: "Mysuru"
          });
          pid = created.id;
        }
        await api.createAppointment({
          patient_id: pid,
          slot_time: String(fd.get("slot_time")),
          visit_type: String(fd.get("visit_type") || "consultation"),
          booking_channel: String(fd.get("booking_channel") || "voice")
        });
        uiState.activeDrawer = null;
        await fetchRoleData(store.activeRole);
      });
    }

    // HMIS Report
    const hmisBtn = container.querySelector('[data-quick-action="generate-hmis"]');
    if (hmisBtn) {
      hmisBtn.addEventListener("click", async () => {
        uiState.hmisReport = await api.getHmisReport();
        render();
      });
    }

    // Sync Offline
    const syncBtn = container.querySelector('[data-quick-action="sync-offline"]');
    if (syncBtn) {
      syncBtn.addEventListener("click", () => triggerSyncNow());
    }

    // Share Code Toggle / Regenerate
    const toggleShareBtn = container.querySelector('[data-quick-action="toggle-share-code"]');
    if (toggleShareBtn) {
      toggleShareBtn.addEventListener("click", async () => {
        const nextActive = toggleShareBtn.getAttribute("data-next-active") === "true";
        await api.toggleShareCode(nextActive).catch(() => null);
        await fetchRoleData("patient");
      });
    }

    const regenShareBtn = container.querySelector('[data-quick-action="regenerate-share-code"]');
    if (regenShareBtn) {
      regenShareBtn.addEventListener("click", async () => {
        await api.regenerateShareCode().catch(() => null);
        await fetchRoleData("patient");
      });
    }

    // Doctor Unlock Patient
    const accessForm = container.querySelector('form[data-form="access-patient"]');
    if (accessForm) {
      accessForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = accessForm.querySelector("#doctor-share-code-input")?.value?.trim();
        if (!code) return;
        try {
          await api.accessPatientByShareCode(code);
          uiState.accessMessage = `Unlocked patient record for share code ${code}.`;
          await fetchRoleData("doctor");
        } catch (err) {
          uiState.accessMessage = `Failed: ${err.message}`;
          render();
        }
      });
    }

    // Doctor Generate Referral
    const refForm = container.querySelector('form[data-form="create-referral"]');
    if (refForm) {
      refForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(refForm);
        uiState.referralResult = await api.createReferral({
          patient_id: Number(fd.get("patient_id")),
          diagnosis: String(fd.get("diagnosis")),
          referred_to: String(fd.get("referred_to")),
          referring_doctor: store.user?.name || "Dr. Arjun",
          recommendations: String(fd.get("recommendations") || "").split(",").map((s) => s.trim()).filter(Boolean)
        });
        render();
      });
    }

    // Doctor Appointment Status
    container.querySelectorAll("[data-appt-status]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-appt-id"));
        const status = btn.getAttribute("data-appt-status");
        await api.updateAppointment(id, { status });
        await fetchRoleData("doctor");
      });
    });
  }

  const unsubscribe = subscribe(render);
  render();

  return () => {
    unsubscribe();
  };
}
