import { api } from "../api/client.js";
import { store, subscribe } from "../state/store.js";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function riskBadge(risk) {
  const r = String(risk || "LOW").toUpperCase();
  const cls = r === "HIGH" ? "badge-high" : r === "MODERATE" ? "badge-moderate" : "badge-low";
  return `<span class="badge ${cls}">${esc(r)}</span>`;
}

export function mountRouteView(container, route) {
  const cleanRoute = (route || "#/dashboard").split("?")[0];
  let loading = true;
  let error = null;
  let state = {
    patients: [],
    history: [],
    heatmap: null,
    stats: null,
    proactive: null,
    appointments: [],
    hmis: null,
    diagResult: null,
    uploadResult: null,
    ttsInfo: null,
    transcribeInfo: null,
    referralResult: null,
    accessMsg: null,
    windowDays: 30,
    listening: false,
    transcript: ""
  };

  async function loadData() {
    loading = true;
    error = null;
    render();
    try {
      const [p, h, hm, st, pr, ap] = await Promise.allSettled([
        api.getPatients(),
        api.getDiagnosisHistory(),
        api.getHeatmap(state.windowDays),
        api.getAnalyticsStats(store.activeRole),
        api.getProactiveBriefing(),
        api.getAppointments()
      ]);
      state.patients = p.status === "fulfilled" && Array.isArray(p.value) ? p.value : [];
      state.history = h.status === "fulfilled" && Array.isArray(h.value) ? h.value : [];
      state.heatmap = hm.status === "fulfilled" ? hm.value : null;
      state.stats = st.status === "fulfilled" ? st.value : null;
      state.proactive = pr.status === "fulfilled" ? pr.value : null;
      state.appointments = ap.status === "fulfilled" && Array.isArray(ap.value) ? ap.value : [];
      if (cleanRoute === "#/gov-report") {
        state.hmis = await api.getHmisReport().catch(() => null);
      }
    } catch (e) {
      error = e.message;
    } finally {
      loading = false;
      render();
    }
  }

  function renderBody() {
    if (loading) return `<section data-widget="loading"><p>Loading ${esc(cleanRoute)}...</p></section>`;
    if (error) return `<section data-widget="error"><p>Error: ${esc(error)}</p></section>`;

    if (cleanRoute.startsWith("#/patients/")) {
      const id = Number(cleanRoute.replace("#/patients/", ""));
      const pat = state.patients.find((x) => x.id === id);
      const diags = state.history.filter((d) => d.patient_id === id);
      return `
        <section data-widget="patient-detail">
          <h2>Patient Record #${esc(id)}</h2>
          ${pat ? `
            <p><strong>${esc(pat.name)}</strong> (${esc(pat.age)} yrs, ${esc(pat.gender)}) — ${esc(pat.village || "")}, ${esc(pat.district || "")}</p>
            <p>Phone: ${esc(pat.phone || "—")} | Share Code: <strong>${esc(pat.share_code)}</strong> | Risk: ${riskBadge(pat.risk_level)}</p>
            <h3>Diagnosis History (${diags.length})</h3>
            <ul>${diags.map((d) => `<li>${esc(d.diagnosis)} (${riskBadge(d.risk_level)}) — ${esc((d.created_at || "").slice(0, 10))}</li>`).join("") || "<li>No diagnoses yet.</li>"}</ul>
          ` : `<p>Patient not found in current scope.</p>`}
        </section>
      `;
    }

    if (cleanRoute === "#/patients" || cleanRoute === "#/patient-grid") {
      return `
        <section data-widget="register-patient">
          <h2>Register New Patient</h2>
          <form data-form="route-register-patient">
            <div class="form-grid">
              <div class="form-field"><label>Name</label><input name="name" required placeholder="Full name" /></div>
              <div class="form-field"><label>Age</label><input name="age" type="number" min="0" max="150" required /></div>
              <div class="form-field"><label>Gender</label><select name="gender"><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></div>
              <div class="form-field"><label>Phone</label><input name="phone" /></div>
              <div class="form-field"><label>Village</label><input name="village" /></div>
              <div class="form-field"><label>District</label><input name="district" value="${esc(store.user?.district || "Mysuru")}" /></div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <label><input type="checkbox" name="is_pregnant" /> Pregnant (ANC)</label>
              <button type="submit" class="btn-primary">Register Patient</button>
            </div>
          </form>
        </section>
        <section data-widget="patient-list">
          <h2>All Scoped Patients (${state.patients.length})</h2>
          <div class="table-wrap">
            ${state.patients.length ? `
              <table>
                <thead><tr><th>ID</th><th>Name</th><th>Age</th><th>Gender</th><th>Village</th><th>District</th><th>Risk</th><th>Share Code</th><th>Action</th></tr></thead>
                <tbody>
                  ${state.patients.map((p) => `
                    <tr>
                      <td>#${esc(p.id)}</td>
                      <td><a href="#/patients/${esc(p.id)}"><strong>${esc(p.name)}</strong></a></td>
                      <td>${esc(p.age)}</td>
                      <td>${esc(p.gender)}</td>
                      <td>${esc(p.village || "—")}</td>
                      <td>${esc(p.district || "—")}</td>
                      <td>${riskBadge(p.risk_level)}</td>
                      <td>${esc(p.share_code)}</td>
                      <td><button type="button" data-delete-patient="${esc(p.id)}">Delete</button></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No patients found.</p>`}
          </div>
        </section>
      `;
    }

    if (cleanRoute === "#/diagnosis") {
      return `
        <section data-widget="voice-diagnosis">
          <h2>Voice &amp; Symptom Diagnosis</h2>
          <form data-form="route-audio-transcribe" style="margin-bottom:0.75rem;">
            <div class="action-bar">
              <input type="file" name="audio" accept="audio/*" required />
              <button type="submit">Transcribe Audio (/transcribe)</button>
              ${state.transcribeInfo ? `<span>Detected: ${esc(state.transcribeInfo.language)} (${esc(state.transcribeInfo.engine)})</span>` : ""}
            </div>
          </form>
          <form data-form="route-diagnose">
            <div class="form-grid">
              <div class="form-field">
                <label>Patient</label>
                <select name="patient_id">
                  <option value="">Walk-in</option>
                  ${state.patients.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-field"><label>SpO2 (%)</label><input name="spo2" type="number" /></div>
              <div class="form-field"><label>Temp (°F)</label><input name="temp" type="number" step="0.1" /></div>
            </div>
            <div class="form-field" style="margin-top:0.75rem;">
              <label>Symptoms (${esc(store.language.toUpperCase())})</label>
              <textarea name="transcription" rows="3" required placeholder="Describe symptoms...">${esc(state.transcript)}</textarea>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <button type="button" data-action="route-mic">${state.listening ? "Listening..." : "Speak Symptoms (Mic)"}</button>
              <button type="submit" class="btn-primary">Run ICMR Diagnosis</button>
            </div>
          </form>
          ${state.diagResult ? `
            <div class="${state.diagResult.refer_to_hospital ? "alert-box" : "drawer-panel"}">
              <p><strong>${esc(state.diagResult.disease_name)}</strong> — ${riskBadge(state.diagResult.risk_level)} (${esc(state.diagResult.confidence_pct)}% | ${esc(state.diagResult.llm_tier)})</p>
              <p>${esc(state.diagResult.clinical_summary)}</p>
              <p><strong>Warning signs:</strong> ${esc((state.diagResult.warning_signs || []).join(" • "))}</p>
              <p><strong>Recommendations:</strong> ${esc((state.diagResult.recommendations || []).join(" • "))}</p>
              <div class="action-bar">
                <button type="button" data-action="route-tts">Speak Result (TTS)</button>
                ${state.ttsInfo ? `<span>Audio: ${esc(state.ttsInfo.filename)}</span>` : ""}
              </div>
            </div>
          ` : ""}
        </section>
        <section data-widget="diagnosis-history">
          <h2>Recent Diagnosis Log (${state.history.length})</h2>
          <div class="table-wrap">
            ${state.history.length ? `
              <table>
                <thead><tr><th>Date</th><th>Disease</th><th>Diagnosis</th><th>Risk</th><th>Hospital Referral</th></tr></thead>
                <tbody>
                  ${state.history.map((d) => `
                    <tr>
                      <td>${esc((d.created_at || "").slice(0, 10))}</td>
                      <td>${esc(d.disease_name)}</td>
                      <td>${esc(d.diagnosis)}</td>
                      <td>${riskBadge(d.risk_level)}</td>
                      <td>${d.refer_to_hospital ? `<span class="badge badge-high">YES</span>` : "No"}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No diagnoses logged yet.</p>`}
          </div>
        </section>
      `;
    }

    if (cleanRoute === "#/heatmap" || cleanRoute === "#/surveillance") {
      const districts = state.heatmap?.districts || [];
      const distCounts = state.stats?.disease_distribution || {};
      return `
        <section data-widget="heatmap-controls">
          <h2>Outbreak Heatmap &amp; Disease Surveillance</h2>
          <div class="action-bar">
            <span>Window:</span>
            ${[7, 14, 30, 90].map((d) => `<button type="button" class="${state.windowDays === d ? "active-drawer" : ""}" data-window="${d}">${d} Days</button>`).join("")}
            <span>Epidemic threshold: &ge; ${esc(state.heatmap?.epidemic_threshold ?? 3)} cases</span>
          </div>
          <div class="table-wrap">
            ${districts.length ? `
              <table>
                <thead><tr><th>District</th><th>Total Cases</th><th>Diseases</th><th>Epidemic Status</th></tr></thead>
                <tbody>
                  ${districts.map((d) => `
                    <tr>
                      <td><strong>${esc(d.district)}</strong></td>
                      <td>${esc(d.total_cases)}</td>
                      <td>${esc(Object.entries(d.diseases || {}).map(([k, v]) => `${k}: ${v}`).join(", "))}</td>
                      <td>${d.community_alert ? `<span class="badge badge-high">ALERT: ${esc((d.epidemic_diseases || []).join(", "))}</span>` : `<span class="badge badge-low">Normal</span>`}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No cases recorded in this window.</p>`}
          </div>
        </section>
        <section data-widget="disease-distribution">
          <h2>Disease Distribution</h2>
          <ul>
            ${Object.entries(distCounts).map(([k, v]) => `<li><strong>${esc(k)}</strong>: ${esc(v)} cases</li>`).join("") || "<li>No diagnoses yet.</li>"}
          </ul>
        </section>
      `;
    }

    if (cleanRoute === "#/tasks" || cleanRoute === "#/reminders" || cleanRoute === "#/immunization") {
      const p = state.proactive || {};
      return `
        <section data-widget="tasks-reminders">
          <h2>${cleanRoute === "#/immunization" ? "Immunization & ANC Schedule" : "Proactive Tasks & Follow-up Reminders"}</h2>
          <h3>Overdue Follow-ups (${(p.overdue_follow_ups || []).length})</h3>
          <ul>${(p.overdue_follow_ups || []).map((x) => `<li>${esc(x.summary)}</li>`).join("") || "<li>None</li>"}</ul>
          <h3>High-Risk Patients (${(p.high_risk_patients || []).length})</h3>
          <ul>${(p.high_risk_patients || []).map((x) => `<li>${esc(x.summary)}</li>`).join("") || "<li>None</li>"}</ul>
          <h3>Upcoming ANC / Immunization Due (${(p.upcoming_anc_immunization || []).length})</h3>
          <ul>${(p.upcoming_anc_immunization || []).map((x) => `<li>${esc(x.summary)}</li>`).join("") || "<li>None</li>"}</ul>
        </section>
      `;
    }

    if (cleanRoute === "#/maternal-health") {
      const pregnant = state.patients.filter((p) => p.is_pregnant);
      return `
        <section data-widget="maternal-registry">
          <h2>Maternal Health &amp; ANC Registry (${pregnant.length})</h2>
          <div class="table-wrap">
            ${pregnant.length ? `
              <table>
                <thead><tr><th>Name</th><th>Age</th><th>Village</th><th>District</th><th>Risk</th></tr></thead>
                <tbody>
                  ${pregnant.map((p) => `
                    <tr>
                      <td><strong>${esc(p.name)}</strong></td>
                      <td>${esc(p.age)}</td>
                      <td>${esc(p.village || "—")}</td>
                      <td>${esc(p.district || "—")}</td>
                      <td>${riskBadge(p.risk_level)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No pregnant patients currently registered. Mark "Pregnant (ANC)" when registering a patient.</p>`}
          </div>
        </section>
      `;
    }

    if (cleanRoute === "#/gov-report") {
      return `
        <section data-widget="hmis-report">
          <h2>Monthly Government HMIS Report</h2>
          <div class="action-bar">
            <button type="button" class="btn-primary" data-action="refresh-hmis">Generate / Refresh HMIS Payload</button>
          </div>
          ${state.hmis ? `<pre>${esc(JSON.stringify(state.hmis, null, 2))}</pre>` : `<p>Loading HMIS payload...</p>`}
        </section>
      `;
    }

    if (cleanRoute === "#/upload-report") {
      return `
        <section data-widget="upload-report">
          <h2>Upload Medical Report (2-Stage AI Vitals Extraction)</h2>
          <form data-form="route-upload-report">
            <div class="form-grid">
              <div class="form-field">
                <label>Patient</label>
                <select name="patient_id" required>
                  ${state.patients.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-field"><label>PDF / Image Report</label><input type="file" name="file" accept=".pdf,image/*,.txt" required /></div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <button type="submit" class="btn-primary">Extract Vitals &amp; Save</button>
            </div>
          </form>
          ${state.uploadResult ? `<pre>${esc(JSON.stringify(state.uploadResult, null, 2))}</pre>` : ""}
        </section>
      `;
    }

    if (cleanRoute === "#/doctor-access" || cleanRoute === "#/access-patient") {
      const pat = state.patients[0];
      return `
        <section data-widget="share-access">
          <h2>${cleanRoute === "#/doctor-access" ? "Doctor Access Share Code" : "Unlock Patient Record & Referrals"}</h2>
          ${store.activeRole === "patient" && pat ? `
            <div class="share-code-box">${esc(pat.share_code)}</div>
            <p>Status: <strong>${pat.share_code_active ? "Active" : "Inactive"}</strong></p>
            <div class="action-bar">
              <button type="button" data-action="route-regen-code">Regenerate Share Code</button>
            </div>
          ` : `
            <form data-form="route-unlock-patient" class="action-bar">
              <input name="code" placeholder="Enter patient share code" required />
              <button type="submit" class="btn-primary">Unlock Patient</button>
            </form>
            ${state.accessMsg ? `<p>${esc(state.accessMsg)}</p>` : ""}
          `}
        </section>
      `;
    }

    if (cleanRoute === "#/voice-booking" || cleanRoute === "#/appointments") {
      return `
        <section data-widget="book-appt">
          <h2>Book Appointment (Voice / Web)</h2>
          <form data-form="route-book-appt">
            <div class="form-grid">
              <div class="form-field">
                <label>Patient</label>
                <select name="patient_id" required>
                  ${state.patients.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-field"><label>Slot Time</label><input name="slot_time" type="datetime-local" required /></div>
              <div class="form-field"><label>Visit Type</label><input name="visit_type" value="consultation" /></div>
              <div class="form-field"><label>Channel</label><select name="booking_channel"><option value="voice">Voice</option><option value="web">Web</option></select></div>
            </div>
            <div class="action-bar" style="margin-top:0.75rem;">
              <button type="submit" class="btn-primary">Book Appointment</button>
            </div>
          </form>
        </section>
        <section data-widget="appt-list">
          <h2>Scheduled Appointments (${state.appointments.length})</h2>
          <div class="table-wrap">
            ${state.appointments.length ? `
              <table>
                <thead><tr><th>ID</th><th>Patient</th><th>Slot</th><th>Type</th><th>Channel</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  ${state.appointments.map((a) => `
                    <tr>
                      <td>#${esc(a.id)}</td>
                      <td>#${esc(a.patient_id)}</td>
                      <td>${esc(a.slot_time)}</td>
                      <td>${esc(a.visit_type)}</td>
                      <td>${esc(a.booking_channel)}</td>
                      <td><span class="badge badge-moderate">${esc(a.status)}</span></td>
                      <td>
                        <button type="button" data-route-appt="confirmed" data-id="${esc(a.id)}">Confirm</button>
                        <button type="button" data-route-appt="completed" data-id="${esc(a.id)}">Complete</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<p>No appointments yet.</p>`}
          </div>
        </section>
      `;
    }

    return `<section data-widget="info"><p>Select an option from the navigation bar.</p></section>`;
  }

  function render() {
    container.innerHTML = `
      <main data-component="dashboard" data-route="${esc(cleanRoute)}">
        <section data-slot="dashboard-shell">
          <div class="shell-title-wrap">
            <h1>${esc(cleanRoute.replace("#/", "").replace(/-/g, " "))}</h1>
            <div class="shell-meta">
              <span>Role: <strong>${esc(store.activeRole || "guest")}</strong></span>
              <a href="#/dashboard" class="role-pill">Back to Dashboard</a>
            </div>
          </div>
        </section>
        ${renderBody()}
      </main>
    `;
    bindEvents();
  }

  function bindEvents() {
    const regForm = container.querySelector('form[data-form="route-register-patient"]');
    if (regForm) {
      regForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(regForm);
        await api.createPatient({
          name: String(fd.get("name")),
          age: Number(fd.get("age")),
          gender: String(fd.get("gender")),
          phone: String(fd.get("phone") || "") || null,
          village: String(fd.get("village") || "") || null,
          district: String(fd.get("district") || "") || null,
          is_pregnant: fd.get("is_pregnant") === "on"
        });
        await loadData();
      });
    }

    container.querySelectorAll("[data-delete-patient]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await api.deletePatient(Number(btn.getAttribute("data-delete-patient")));
        await loadData();
      });
    });

    const transcribeForm = container.querySelector('form[data-form="route-audio-transcribe"]');
    if (transcribeForm) {
      transcribeForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const file = new FormData(transcribeForm).get("audio");
        if (!file) return;
        state.transcribeInfo = await api.transcribeAudio(file, store.language);
        if (state.transcribeInfo.text) state.transcript = state.transcribeInfo.text;
        render();
      });
    }

    const micBtn = container.querySelector('[data-action="route-mic"]');
    if (micBtn) {
      micBtn.addEventListener("click", () => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) return alert("Browser SpeechRecognition unavailable.");
        const rec = new SR();
        rec.lang = store.language === "kn" ? "kn-IN" : store.language === "hi" ? "hi-IN" : "en-IN";
        state.listening = true;
        render();
        rec.onresult = (ev) => { state.transcript = ev.results[0][0].transcript; state.listening = false; render(); };
        rec.onerror = () => { state.listening = false; render(); };
        rec.start();
      });
    }

    const diagForm = container.querySelector('form[data-form="route-diagnose"]');
    if (diagForm) {
      diagForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(diagForm);
        state.diagResult = await api.runDiagnosis({
          transcription: String(fd.get("transcription")),
          patient_id: fd.get("patient_id") ? Number(fd.get("patient_id")) : null,
          language: store.language,
          vitals: {
            spo2: fd.get("spo2") ? Number(fd.get("spo2")) : undefined,
            temp: fd.get("temp") ? Number(fd.get("temp")) : undefined
          }
        });
        await loadData();
      });
    }

    const ttsBtn = container.querySelector('[data-action="route-tts"]');
    if (ttsBtn && state.diagResult) {
      ttsBtn.addEventListener("click", async () => {
        state.ttsInfo = await api.synthesizeTts({ text: state.diagResult.clinical_summary, language: store.language });
        render();
      });
    }

    container.querySelectorAll("[data-window]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.windowDays = Number(btn.getAttribute("data-window"));
        await loadData();
      });
    });

    const hmisBtn = container.querySelector('[data-action="refresh-hmis"]');
    if (hmisBtn) {
      hmisBtn.addEventListener("click", async () => {
        state.hmis = await api.getHmisReport();
        render();
      });
    }

    const upForm = container.querySelector('form[data-form="route-upload-report"]');
    if (upForm) {
      upForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(upForm);
        state.uploadResult = await api.extractReportFile(fd.get("file"), fd.get("patient_id"));
        render();
      });
    }

    const regenBtn = container.querySelector('[data-action="route-regen-code"]');
    if (regenBtn) {
      regenBtn.addEventListener("click", async () => {
        await api.regenerateShareCode();
        await loadData();
      });
    }

    const unlockForm = container.querySelector('form[data-form="route-unlock-patient"]');
    if (unlockForm) {
      unlockForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = new FormData(unlockForm).get("code");
        try {
          await api.accessPatientByShareCode(String(code));
          state.accessMsg = `Unlocked patient for code ${code}.`;
          await loadData();
        } catch (err) {
          state.accessMsg = err.message;
          render();
        }
      });
    }

    const bookForm = container.querySelector('form[data-form="route-book-appt"]');
    if (bookForm) {
      bookForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(bookForm);
        await api.createAppointment({
          patient_id: Number(fd.get("patient_id")),
          slot_time: String(fd.get("slot_time")),
          visit_type: String(fd.get("visit_type") || "consultation"),
          booking_channel: String(fd.get("booking_channel") || "voice")
        });
        await loadData();
      });
    }

    container.querySelectorAll("[data-route-appt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await api.updateAppointment(Number(btn.getAttribute("data-id")), { status: btn.getAttribute("data-route-appt") });
        await loadData();
      });
    });
  }

  const unsub = subscribe(() => {});
  loadData();
  return () => unsub();
}

