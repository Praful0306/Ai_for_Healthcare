import type {
  AccessCodeCreated,
  AccessCodeInfo,
  AccessLogEntry,
  Appointment,
  BookAppointmentRequest,
  Consultation,
  DoctorPublic,
  Encounter,
  Observation,
  ObservationInput,
  Ok,
  Patient,
  PatientSummary,
  RescheduleRequest,
  Slot,
  TriageInput,
  TriageResult,
} from "@contracts";
import { OBSERVATION_UNITS } from "@contracts";
import { evaluateTriage } from "@rules";
import { ApiClientError, type MockHandler } from "@/lib/http";
import { getActiveMockUser, mockDoctorApps, MOCK_VILLAGES } from "@/features/auth/mocks";

export const mockPatients: Patient[] = [
  {
    id: "pat-lakshmi-1",
    health_id: "SH-8421-9K3P",
    owner_user_id: "usr-cit-1",
    guardian_patient_id: null,
    full_name: "Lakshmi Devi",
    dob: "1998-05-14",
    age_years: 28,
    sex: "F",
    phone_masked: "+9190******01",
    blood_group: "B+",
    village_id: MOCK_VILLAGES[0].id,
    village_name: MOCK_VILLAGES[0].name,
    allergies: ["Sulfa drugs"],
    chronic_conditions: ["Gestational hypertension watch"],
    current_medications: ["Iron + Folic Acid (IFA)", "Calcium 500mg"],
    is_pregnant: true,
    gestation_weeks: 32,
    emergency_contact: "+9190******09",
    assigned_asha_user_id: "usr-asha-1",
    preferences: {
      preferred_language: "kn",
      has_smartphone: false,
      allow_ai_calls: true,
      allow_ai_calls_at: "2026-12-01T08:00:00Z",
      call_window_start: "09:00",
      call_window_end: "19:00",
      voice_gender_pref: "female",
      notify_push: true,
      notify_email: false,
    },
    created_at: "2026-11-10T08:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
  },
];

const now = Date.now();
const dayMs = 86_400_000;

export const mockObservations: Observation[] = [
  {
    id: "obs-1",
    patient_id: "pat-lakshmi-1",
    encounter_id: "enc-1",
    code: "bp_systolic",
    value_num: 122,
    value_text: null,
    unit: "mmHg",
    observed_at: new Date(now - 21 * dayMs).toISOString(),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-2",
    patient_id: "pat-lakshmi-1",
    encounter_id: "enc-1",
    code: "bp_diastolic",
    value_num: 78,
    value_text: null,
    unit: "mmHg",
    observed_at: new Date(now - 21 * dayMs).toISOString(),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-3",
    patient_id: "pat-lakshmi-1",
    encounter_id: "enc-2",
    code: "bp_systolic",
    value_num: 134,
    value_text: null,
    unit: "mmHg",
    observed_at: new Date(now - 10 * dayMs).toISOString(),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-4",
    patient_id: "pat-lakshmi-1",
    encounter_id: "enc-2",
    code: "bp_systolic",
    value_num: 138,
    value_text: null,
    unit: "mmHg",
    observed_at: new Date(now - 2 * dayMs).toISOString(),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-5",
    patient_id: "pat-lakshmi-1",
    encounter_id: "enc-2",
    code: "hemoglobin",
    value_num: 10.8,
    value_text: null,
    unit: "g/dL",
    observed_at: new Date(now - 2 * dayMs).toISOString(),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-6",
    patient_id: "pat-lakshmi-1",
    encounter_id: "enc-2",
    code: "spo2",
    value_num: 98,
    value_text: null,
    unit: "%",
    observed_at: new Date(now - 2 * dayMs).toISOString(),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
];

export const mockEncounters: Encounter[] = [
  {
    id: "enc-2",
    patient_id: "pat-lakshmi-1",
    type: "ANC",
    performed_by_user_id: "usr-asha-1",
    performed_by_name: "Sunita Patil",
    performed_by_role: "asha",
    facility_id: null,
    occurred_at: new Date(now - 2 * dayMs).toISOString(),
    notes: "Routine 32-week ANC home checkup. Mild ankle swelling noted.",
    observations: mockObservations.slice(3),
    triage: {
      rules_version: "2026.12.0",
      risk: "MEDIUM",
      refer: false,
      recommended_urgency: "ROUTINE",
      red_flags: [],
      conditions: [],
      advice_key: "anc_bp_watch",
      advice_text: "Continue daily rest on left side, IFA tablets, and monitor BP at CHC.",
      asha_actions: ["Monitor BP in 3 days"],
      asha_kit_medicines: ["IFA tablet"],
      self_care: ["Rest on left side", "Reduce excess salt"],
      call_108: false,
      disclaimer: "Clinical decision support only.",
      llm_explanation: null,
    },
    triage_id: "tri-2",
    created_at: new Date(now - 2 * dayMs).toISOString(),
  },
];

export const mockConsultations: Consultation[] = [
  {
    id: "con-1",
    patient_id: "pat-lakshmi-1",
    doctor_user_id: "usr-doc-1",
    doctor_name: "Dr. Prakash Patil",
    doctor_reg_number: "KMC-88412",
    subjective: "32 weeks pregnant, mild pedal edema, no headache or visual symptoms at visit.",
    objective: "BP 134/84 mmHg, Hb 10.8 g/dL, FHR 142 bpm regular.",
    assessment: "Gestational hypertension watch + mild anaemia.",
    plan: "Repeat BP in 48-72h via ASHA, continue IFA + Calcium.",
    diagnosis_text: "32-week ANC with borderline BP & mild anaemia",
    advice_for_asha: "Check BP twice weekly and refer immediately if BP >= 140/90 or headache.",
    follow_up_date: new Date(now + 3 * dayMs).toISOString().slice(0, 10),
    prescription: [
      { drug_name: "Iron + Folic Acid", dosage: "100mg / 500mcg", frequency: "Once daily", duration_days: 30, instructions: "After lunch with citrus" },
      { drug_name: "Calcium Carbonate", dosage: "500mg", frequency: "Twice daily", duration_days: 30, instructions: "Avoid taking together with Iron" },
    ],
    signed_at: new Date(now - 10 * dayMs).toISOString(),
    created_at: new Date(now - 10 * dayMs).toISOString(),
  },
];

export const mockAppointments: Appointment[] = [
  {
    id: "apt-1",
    patient_id: "pat-lakshmi-1",
    patient_name: "Lakshmi Devi",
    doctor_user_id: "usr-doc-1",
    doctor_name: "Dr. Prakash Patil",
    facility_id: "fac-chc-kalghatgi",
    facility_name: "CHC Kalghatgi",
    slot_start: new Date(now + dayMs).toISOString().slice(0, 10) + "T04:00:00Z",
    slot_end: new Date(now + dayMs).toISOString().slice(0, 10) + "T04:15:00Z",
    mode: "IN_PERSON",
    status: "CONFIRMED",
    reason: "32-week ANC blood pressure review",
    booked_by_kind: "AUTOMATION",
    referral_id: null,
    confirmation_status: "CONFIRMED_BY_PATIENT",
    created_at: new Date(now - 6 * 3600_000).toISOString(),
  },
];

export const mockAccessCodes: AccessCodeInfo[] = [
  {
    id: "code-1",
    patient_id: "pat-lakshmi-1",
    purpose: "GENERAL",
    restricted_doctor_id: null,
    restricted_facility_id: null,
    redeem_by: new Date(now + 18 * 3600_000).toISOString(),
    redeemed_at: null,
    revoked_at: null,
    created_at: new Date(now - 6 * 3600_000).toISOString(),
  },
];

export const mockAccessLogs: AccessLogEntry[] = [
  {
    id: "log-1",
    actor_name: "Dr. Prakash Patil",
    actor_role: "doctor",
    action: "PATIENT_VIEW",
    via: "APPOINTMENT",
    occurred_at: new Date(now - 10 * dayMs).toISOString(),
  },
  {
    id: "log-2",
    actor_name: "Sunita Patil",
    actor_role: "asha",
    action: "ENCOUNTER_CREATE",
    via: "ASHA_SCOPE",
    occurred_at: new Date(now - 2 * dayMs).toISOString(),
  },
];

function getPatientOr404(id: string): Patient {
  const p = mockPatients.find((item) => item.id === id);
  if (!p) throw new ApiClientError("NOT_FOUND", "Patient not found", 404, "mock");
  return p;
}

export const handlers: Record<string, MockHandler> = {
  "GET /me/patients": () => {
    const user = getActiveMockUser();
    return mockPatients.filter(
      (p) => p.owner_user_id === user.me.id || user.me.self_patient_id === p.id,
    );
  },

  "GET /patients/{id}": ({ params }) => getPatientOr404(params.id),

  "GET /patients/{id}/summary": ({ params }): PatientSummary => {
    const patient = getPatientOr404(params.id);
    return {
      patient,
      latest_vitals: mockObservations.filter((o) => o.patient_id === patient.id).slice(-6),
      recent_encounters: mockEncounters.filter((e) => e.patient_id === patient.id),
      recent_consultations: mockConsultations.filter((c) => c.patient_id === patient.id),
      referrals: [],
      upcoming_appointments: mockAppointments.filter(
        (a) => a.patient_id === patient.id && a.status !== "CANCELLED",
      ),
      assigned_asha: {
        user_id: "usr-asha-1",
        public_code: "AS-1001-0001",
        full_name: "Sunita Patil",
        phone_masked: "+9198******11",
        villages: ["Garag", "Mugad"],
      },
      active_grant: {
        id: "grant-1",
        patient_id: patient.id,
        patient_name: patient.full_name,
        patient_health_id: patient.health_id,
        doctor_user_id: "usr-doc-1",
        doctor_name: "Dr. Prakash Patil",
        facility_name: "CHC Kalghatgi",
        via: "APPOINTMENT",
        starts_at: new Date(now - 3600_000).toISOString(),
        expires_at: new Date(now + 23 * 3600_000).toISOString(),
        revoked_at: null,
        reason: "Scheduled ANC appointment",
      },
    };
  },

  "GET /patients/{id}/encounters": ({ params }) =>
    mockEncounters.filter((e) => e.patient_id === params.id),

  "GET /patients/{id}/consultations": ({ params }) =>
    mockConsultations.filter((c) => c.patient_id === params.id),

  "GET /patients/{id}/observations": ({ params, query }) => {
    const code = query.get("code");
    return mockObservations.filter(
      (o) => o.patient_id === params.id && (!code || o.code === code),
    );
  },

  "POST /patients/{id}/observations": ({ params, body }) => {
    const patient = getPatientOr404(params.id);
    const inputs = body as ObservationInput[];
    const user = getActiveMockUser();
    const created: Observation[] = inputs.map((inp, idx) => ({
      id: `obs-${Date.now()}-${idx}`,
      patient_id: patient.id,
      encounter_id: null,
      code: inp.code,
      value_num: inp.value_num ?? null,
      value_text: inp.value_text ?? null,
      unit: inp.unit ?? OBSERVATION_UNITS[inp.code] ?? "",
      observed_at: inp.observed_at ?? new Date().toISOString(),
      source: inp.source ?? "MANUAL",
      recorded_by_name: user.me.full_name,
    }));
    mockObservations.push(...created);
    return created;
  },

  "POST /triage/assess": ({ body }): TriageResult => {
    const inp = body as TriageInput;
    return evaluateTriage(inp) as unknown as TriageResult;
  },

  "GET /doctors": ({ query }): DoctorPublic[] => {
    const spec = (query.get("specialization") ?? "").toLowerCase();
    const pType = query.get("practice_type") ?? "";
    const lang = query.get("language") ?? "";
    return mockDoctorApps
      .filter((d) => d.verification_status === "APPROVED")
      .filter(
        (d) =>
          (!spec || d.specialization.toLowerCase().includes(spec)) &&
          (!pType || d.practice_type === pType) &&
          (!lang || d.languages.includes(lang as "en" | "kn" | "hi")),
      )
      .map((d) => ({
        user_id: d.user_id,
        public_code: d.public_code ?? "DR-0000-0000",
        full_name: d.full_name,
        qualification: d.qualification,
        specialization: d.specialization,
        years_experience: d.years_experience,
        languages: d.languages,
        practice_type: d.practice_type,
        facility_id: d.facility_id,
        facility_name: d.facility_name ?? "PHC",
        district: "Dharwad",
        verified: true,
      }));
  },

  "GET /doctors/{user_id}/slots": ({ params, query }): Slot[] => {
    const date = query.get("date") ?? new Date(Date.now() + dayMs).toISOString().slice(0, 10);
    const doc = mockDoctorApps.find((d) => d.user_id === params.user_id);
    if (!doc) return [];
    const hours = ["03:30", "04:00", "04:30", "05:00", "05:30", "06:00"];
    return hours.map((hhmm) => {
      const start = `${date}T${hhmm}:00Z`;
      const endMin = Number(hhmm.slice(3)) + 15;
      const end = `${date}T${hhmm.slice(0, 2)}:${String(endMin).padStart(2, "0")}:00Z`;
      const taken = mockAppointments.some(
        (a) =>
          a.doctor_user_id === params.user_id &&
          a.slot_start === start &&
          a.status !== "CANCELLED",
      );
      return {
        doctor_user_id: params.user_id,
        facility_id: doc.facility_id,
        slot_start: start,
        slot_end: end,
        available: !taken,
      };
    });
  },

  "POST /appointments": ({ body }): Appointment => {
    const req = body as BookAppointmentRequest;
    const conflict = mockAppointments.some(
      (a) =>
        a.doctor_user_id === req.doctor_user_id &&
        a.slot_start === req.slot_start &&
        a.status !== "CANCELLED",
    );
    if (conflict) {
      throw new ApiClientError("SLOT_TAKEN", "Selected slot is already booked", 409, "mock");
    }
    const pat = getPatientOr404(req.patient_id);
    const doc = mockDoctorApps.find((d) => d.user_id === req.doctor_user_id);
    const endIso = new Date(new Date(req.slot_start).getTime() + 15 * 60_000).toISOString();
    const appt: Appointment = {
      id: `apt-${Date.now()}`,
      patient_id: pat.id,
      patient_name: pat.full_name,
      doctor_user_id: req.doctor_user_id,
      doctor_name: doc?.full_name ?? "Doctor",
      facility_id: doc?.facility_id ?? "fac-chc-kalghatgi",
      facility_name: doc?.facility_name ?? "CHC Kalghatgi",
      slot_start: req.slot_start,
      slot_end: endIso,
      mode: req.mode ?? "IN_PERSON",
      status: "BOOKED",
      reason: req.reason ?? null,
      booked_by_kind: "CITIZEN",
      referral_id: req.referral_id ?? null,
      confirmation_status: "PENDING",
      created_at: new Date().toISOString(),
    };
    mockAppointments.unshift(appt);
    return appt;
  },

  "GET /me/appointments": () => {
    const user = getActiveMockUser();
    return mockAppointments.filter((a) => a.patient_id === (user.me.self_patient_id ?? "pat-lakshmi-1"));
  },

  "POST /appointments/{id}/cancel": ({ params }) => {
    const appt = mockAppointments.find((a) => a.id === params.id);
    if (!appt) throw new ApiClientError("NOT_FOUND", "Appointment not found", 404, "mock");
    appt.status = "CANCELLED";
    return appt;
  },

  "POST /appointments/{id}/reschedule": ({ params, body }) => {
    const req = body as RescheduleRequest;
    const appt = mockAppointments.find((a) => a.id === params.id);
    if (!appt) throw new ApiClientError("NOT_FOUND", "Appointment not found", 404, "mock");
    appt.slot_start = req.new_slot_start;
    appt.slot_end = new Date(new Date(req.new_slot_start).getTime() + 15 * 60_000).toISOString();
    return appt;
  },

  "POST /access-codes": ({ body }): AccessCodeCreated => {
    const req = body as { patient_id: string };
    const code = "K7M4-P9Q2";
    const id = `code-${Date.now()}`;
    const redeemBy = new Date(Date.now() + 24 * 3600_000).toISOString();
    mockAccessCodes.unshift({
      id,
      patient_id: req.patient_id,
      purpose: "GENERAL",
      restricted_doctor_id: null,
      restricted_facility_id: null,
      redeem_by: redeemBy,
      redeemed_at: null,
      revoked_at: null,
      created_at: new Date().toISOString(),
    });
    return {
      id,
      patient_id: req.patient_id,
      code,
      qr_payload: `sahayak:access:${code}`,
      redeem_by: redeemBy,
      purpose: "GENERAL",
    };
  },

  "GET /patients/{id}/access-codes": ({ params }) =>
    mockAccessCodes.filter((c) => c.patient_id === params.id),

  "POST /access-codes/{id}/revoke": ({ params }) => {
    const c = mockAccessCodes.find((item) => item.id === params.id);
    if (!c) throw new ApiClientError("NOT_FOUND", "Code not found", 404, "mock");
    c.revoked_at = new Date().toISOString();
    return c;
  },

  "GET /patients/{id}/access-log": () => mockAccessLogs,

  "POST /patients/{id}/grants/{grant_id}/revoke": ({ params }) => ({
    id: params.grant_id,
    patient_id: params.id,
    patient_name: "Lakshmi Devi",
    patient_health_id: "SH-8421-9K3P",
    doctor_user_id: "usr-doc-1",
    doctor_name: "Dr. Prakash Patil",
    facility_name: "CHC Kalghatgi",
    via: "APPOINTMENT",
    starts_at: new Date(now - 3600_000).toISOString(),
    expires_at: new Date(now + 23 * 3600_000).toISOString(),
    revoked_at: new Date().toISOString(),
    reason: "Revoked by patient",
  }),

  "GET /push/vapid-public-key": () => ({ key: "mock-vapid-public-key" }),
  "POST /push/subscribe": (): Ok => ({ ok: true }),
};
