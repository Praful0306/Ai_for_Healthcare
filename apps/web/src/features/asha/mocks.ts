import { evaluateTriage } from "@rules/ts/engine";
import {
  OBSERVATION_UNITS,
  type AccessCodeCreateRequest,
  type AccessCodeCreated,
  type AccessCodeInfo,
  type AccessGrant,
  type AccessLogEntry,
  type Appointment,
  type AshaRef,
  type AshaToday,
  type AvailabilityRule,
  type Consultation,
  type ConsultationAshaView,
  type CreateEncounterRequest,
  type CreatePatientRequest,
  type CreateReferralRequest,
  type DoctorPublic,
  type Encounter,
  type Facility,
  type Lang,
  type Observation,
  type ObservationInput,
  type Patient,
  type PatientSummary,
  type Referral,
  type ReferralPacket,
  type Task,
  type TaskUpdate,
  type TriageAssessment,
  type TriageInput,
  type Village,
} from "@contracts";
import { ApiClientError, type MockHandler } from "@/lib/http";

function isoHoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export const mockVillages: Village[] = [
  { id: "vil-garag", code: "LGD-21801", name: "Garag", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-mugad", code: "LGD-21802", name: "Mugad", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-amminabhavi", code: "LGD-21803", name: "Amminabhavi", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-hebbali", code: "LGD-21804", name: "Hebballi", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
];

export const mockFacilities: Facility[] = [
  {
    id: "fac-phc-garag",
    code: "PHC-GRG-01",
    name: "PHC Garag",
    type: "PHC",
    ownership: "GOVT",
    district: "Dharwad",
    block: "Dharwad",
    address: "Main Road, Garag",
    phone: "+918362400101",
  },
  {
    id: "fac-chc-kalghatgi",
    code: "CHC-KLG-02",
    name: "CHC Kalghatgi",
    type: "CHC",
    ownership: "GOVT",
    district: "Dharwad",
    block: "Kalghatgi",
    address: "Station Road, Kalghatgi",
    phone: "+918362400202",
  },
  {
    id: "fac-dh-dharwad",
    code: "DH-DWD-03",
    name: "District Hospital Dharwad",
    type: "DH",
    ownership: "GOVT",
    district: "Dharwad",
    block: "Dharwad",
    address: "PB Road, Dharwad",
    phone: "+918362400303",
  },
];

export const mockDoctors: DoctorPublic[] = [
  {
    user_id: "doc-patil",
    public_code: "DR-PATIL1",
    full_name: "Dr. Prakash Patil",
    qualification: "MBBS, MD (Obstetrics)",
    specialization: "General Medicine & Maternal Care",
    years_experience: 11,
    languages: ["kn", "en", "hi"],
    practice_type: "GOVT",
    facility_id: "fac-chc-kalghatgi",
    facility_name: "CHC Kalghatgi",
    district: "Dharwad",
    verified: true,
  },
  {
    user_id: "doc-desai",
    public_code: "DR-DESAI2",
    full_name: "Dr. Ananya Desai",
    qualification: "MBBS",
    specialization: "Primary Care",
    years_experience: 6,
    languages: ["kn", "en"],
    practice_type: "GOVT",
    facility_id: "fac-phc-garag",
    facility_name: "PHC Garag",
    district: "Dharwad",
    verified: true,
  },
];

export const mockAshaRef: AshaRef = {
  user_id: "asha-sunita",
  public_code: "AS-1001-2002",
  full_name: "Sunita Patil",
  phone_masked: "+9198******12",
  villages: ["Garag", "Mugad"],
};

export const mockPatients: Patient[] = [
  {
    id: "pat-lakshmi",
    health_id: "SH-LAKSHMI-9A",
    owner_user_id: "cit-lakshmi",
    guardian_patient_id: null,
    full_name: "Lakshmi Devi",
    dob: "1999-05-14",
    age_years: 27,
    sex: "F",
    phone_masked: "+9198******10",
    blood_group: "B+",
    village_id: "vil-garag",
    village_name: "Garag",
    allergies: ["Sulfa drugs"],
    chronic_conditions: ["Gestational hypertension"],
    current_medications: ["Iron-Folic Acid", "Calcium"],
    is_pregnant: true,
    gestation_weeks: 32,
    emergency_contact: "+919845001122",
    assigned_asha_user_id: "asha-sunita",
    preferences: {
      preferred_language: "kn",
      has_smartphone: false,
      allow_ai_calls: true,
      allow_ai_calls_at: isoDaysAgo(15),
      call_window_start: "09:00",
      call_window_end: "19:00",
      voice_gender_pref: "female",
      notify_push: false,
      notify_email: false,
    },
    created_at: isoDaysAgo(45),
    updated_at: isoDaysAgo(1),
  },
  {
    id: "pat-ramesh",
    health_id: "SH-RAMESH-4C",
    owner_user_id: null,
    guardian_patient_id: null,
    full_name: "Ramesh Gowda",
    dob: "1974-09-02",
    age_years: 52,
    sex: "M",
    phone_masked: "+9197******44",
    blood_group: "O+",
    village_id: "vil-mugad",
    village_name: "Mugad",
    allergies: [],
    chronic_conditions: ["Type 2 Diabetes"],
    current_medications: ["Metformin 500mg"],
    is_pregnant: false,
    gestation_weeks: null,
    emergency_contact: "+919740008811",
    assigned_asha_user_id: "asha-sunita",
    preferences: {
      preferred_language: "kn",
      has_smartphone: true,
      allow_ai_calls: true,
      allow_ai_calls_at: isoDaysAgo(20),
      call_window_start: "09:00",
      call_window_end: "19:00",
      voice_gender_pref: "none",
      notify_push: true,
      notify_email: false,
    },
    created_at: isoDaysAgo(30),
    updated_at: isoDaysAgo(2),
  },
];

export const mockObservations: Observation[] = [
  {
    id: "obs-1",
    patient_id: "pat-lakshmi",
    encounter_id: "enc-1",
    code: "bp_systolic",
    value_num: 132,
    value_text: null,
    unit: "mmHg",
    observed_at: isoDaysAgo(14),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-2",
    patient_id: "pat-lakshmi",
    encounter_id: "enc-1",
    code: "bp_diastolic",
    value_num: 84,
    value_text: null,
    unit: "mmHg",
    observed_at: isoDaysAgo(14),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-3",
    patient_id: "pat-lakshmi",
    encounter_id: "enc-2",
    code: "bp_systolic",
    value_num: 138,
    value_text: null,
    unit: "mmHg",
    observed_at: isoDaysAgo(7),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-4",
    patient_id: "pat-lakshmi",
    encounter_id: "enc-2",
    code: "bp_diastolic",
    value_num: 88,
    value_text: null,
    unit: "mmHg",
    observed_at: isoDaysAgo(7),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-5",
    patient_id: "pat-lakshmi",
    encounter_id: "enc-2",
    code: "hemoglobin",
    value_num: 10.4,
    value_text: null,
    unit: "g/dL",
    observed_at: isoDaysAgo(7),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
  {
    id: "obs-6",
    patient_id: "pat-ramesh",
    encounter_id: "enc-3",
    code: "blood_glucose_random",
    value_num: 215,
    value_text: null,
    unit: "mg/dL",
    observed_at: isoDaysAgo(5),
    source: "MANUAL",
    recorded_by_name: "Sunita Patil",
  },
];

export const mockEncounters: Encounter[] = [
  {
    id: "enc-2",
    patient_id: "pat-lakshmi",
    type: "ANC",
    performed_by_user_id: "asha-sunita",
    performed_by_name: "Sunita Patil",
    performed_by_role: "asha",
    facility_id: null,
    occurred_at: isoDaysAgo(7),
    notes: "ANC week 31 check-up. Mild ankle swelling noted; counselled on danger signs.",
    observations: mockObservations.filter((o) => o.encounter_id === "enc-2"),
    triage: evaluateTriage({
      age_years: 27,
      sex: "F",
      is_pregnant: true,
      gestation_weeks: 31,
      symptoms: ["fatigue"],
      vitals: { bp_systolic: 138, bp_diastolic: 88, hemoglobin: 10.4 },
      language: "en",
    }),
    triage_id: "tri-2",
    created_at: isoDaysAgo(7),
  },
  {
    id: "enc-3",
    patient_id: "pat-ramesh",
    type: "ASHA_HOME_VISIT",
    performed_by_user_id: "asha-sunita",
    performed_by_name: "Sunita Patil",
    performed_by_role: "asha",
    facility_id: null,
    occurred_at: isoDaysAgo(5),
    notes: "Routine diabetes check in Mugad.",
    observations: mockObservations.filter((o) => o.encounter_id === "enc-3"),
    triage: evaluateTriage({
      age_years: 52,
      sex: "M",
      is_pregnant: false,
      symptoms: ["polyuria"],
      vitals: { blood_glucose_random: 215 },
      language: "en",
    }),
    triage_id: "tri-3",
    created_at: isoDaysAgo(5),
  },
];

export const mockConsultations: Consultation[] = [
  {
    id: "cons-1",
    patient_id: "pat-lakshmi",
    doctor_user_id: "doc-patil",
    doctor_name: "Dr. Prakash Patil",
    doctor_reg_number: "KMC-44981",
    subjective: "31w primigravida with mild pedal edema and borderline BP.",
    objective: "BP 138/88 mmHg, FHR 142 bpm, urine albumin trace.",
    assessment: "Mild gestational hypertension without severe features.",
    plan: "Monitor BP every 3 days via ASHA, repeat urine protein, strict danger-sign precautions.",
    diagnosis_text: "Gestational Hypertension (Mild)",
    advice_for_asha: "Check BP twice this week. Refer immediately if BP >= 140/90 or headache/blurred vision.",
    follow_up_date: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    prescription: [
      {
        drug_name: "Tab. Iron + Folic Acid",
        dosage: "100mg / 500mcg",
        frequency: "0-1-0",
        duration_days: 30,
        instructions: "Take after lunch with citrus juice",
      },
    ],
    signed_at: isoDaysAgo(6),
    created_at: isoDaysAgo(6),
  },
];

export const mockReferrals: Referral[] = [
  {
    id: "ref-1",
    patient_id: "pat-lakshmi",
    patient_name: "Lakshmi Devi",
    patient_health_id: "SH-LAKSHMI-9A",
    triage_id: "tri-2",
    from_user_id: "asha-sunita",
    from_asha_name: "Sunita Patil",
    to_facility_id: "fac-chc-kalghatgi",
    to_facility_name: "CHC Kalghatgi",
    to_doctor_id: "doc-patil",
    to_doctor_name: "Dr. Prakash Patil",
    urgency: "URGENT",
    reason_category: "SUSPECTED_PREECLAMPSIA",
    reason_text: "BP rising at 32 weeks gestation; needs obstetric evaluation.",
    status: "BOOKED",
    appointment_id: "appt-1",
    appointment_slot_start: isoHoursFromNow(4),
    doctor_response: null,
    advice_for_asha: null,
    created_at: isoDaysAgo(1),
    acknowledged_at: null,
    responded_at: null,
    closed_at: null,
  },
];

export const mockTasks: Task[] = [
  {
    id: "task-1",
    assignee_user_id: "asha-sunita",
    patient_id: "pat-lakshmi",
    patient_name: "Lakshmi Devi",
    type: "HIGH_RISK_VISIT",
    title: "Recheck BP and danger signs for Lakshmi (32w ANC)",
    due_date: new Date().toISOString().slice(0, 10),
    priority: 1,
    status: "PENDING",
    source: "AUTO",
    created_at: isoDaysAgo(1),
  },
  {
    id: "task-2",
    assignee_user_id: "asha-sunita",
    patient_id: "pat-ramesh",
    patient_name: "Ramesh Gowda",
    type: "FOLLOW_UP",
    title: "Check fasting blood glucose and medication adherence",
    due_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    priority: 2,
    status: "PENDING",
    source: "DOCTOR",
    created_at: isoDaysAgo(2),
  },
];

export const mockAccessCodes: AccessCodeInfo[] = [
  {
    id: "ac-1",
    patient_id: "pat-ramesh",
    purpose: "GENERAL",
    restricted_doctor_id: null,
    restricted_facility_id: null,
    redeem_by: isoHoursFromNow(18),
    redeemed_at: null,
    revoked_at: null,
    created_at: isoDaysAgo(0),
  },
];

export const mockAccessCodeSecrets = new Map<string, string>([["SAH8K92M", "pat-ramesh"]]);

export const mockGrants: AccessGrant[] = [
  {
    id: "grant-1",
    patient_id: "pat-lakshmi",
    patient_name: "Lakshmi Devi",
    patient_health_id: "SH-LAKSHMI-9A",
    doctor_user_id: "doc-patil",
    doctor_name: "Dr. Prakash Patil",
    facility_name: "CHC Kalghatgi",
    via: "REFERRAL_CODE",
    starts_at: isoDaysAgo(0),
    expires_at: isoHoursFromNow(22),
    revoked_at: null,
    reason: null,
  },
];

export const mockAccessLog: AccessLogEntry[] = [
  {
    id: "alog-1",
    actor_name: "Dr. Prakash Patil",
    actor_role: "doctor",
    action: "PATIENT_VIEW",
    via: "REFERRAL_CODE",
    occurred_at: isoDaysAgo(0),
  },
];

export const mockReviewQueue: TriageAssessment[] = [
  {
    id: "tri-2",
    patient_id: "pat-lakshmi",
    patient_name: "Lakshmi Devi",
    patient_health_id: "SH-LAKSHMI-9A",
    encounter_id: "enc-2",
    rules_version: "2026.12.0",
    risk: "HIGH",
    red_flags: [],
    conditions: [
      {
        condition_id: "maternal_danger",
        name: "Maternal Danger Signs / Pre-eclampsia",
        score: 2,
        matched_symptoms: [],
        matched_vitals: ["bp_systolic"],
      },
    ],
    advice_text: "High risk pregnancy indicator detected. Schedule urgent PHC/CHC review.",
    refer: true,
    review_status: "PENDING",
    reviewer_notes: null,
    reviewed_by_name: null,
    reviewed_at: null,
    created_at: isoDaysAgo(1),
  },
];

export const mockAppointments: Appointment[] = [
  {
    id: "appt-1",
    patient_id: "pat-lakshmi",
    patient_name: "Lakshmi Devi",
    doctor_user_id: "doc-patil",
    doctor_name: "Dr. Prakash Patil",
    facility_id: "fac-chc-kalghatgi",
    facility_name: "CHC Kalghatgi",
    slot_start: isoHoursFromNow(3),
    slot_end: isoHoursFromNow(3.25),
    mode: "IN_PERSON",
    status: "CONFIRMED",
    reason: "Suspected Pre-eclampsia referral review",
    booked_by_kind: "AUTOMATION",
    referral_id: "ref-1",
    confirmation_status: "CONFIRMED_BY_PATIENT",
    created_at: isoDaysAgo(1),
  },
  {
    id: "appt-2",
    patient_id: "pat-ramesh",
    patient_name: "Ramesh Gowda",
    doctor_user_id: "doc-patil",
    doctor_name: "Dr. Prakash Patil",
    facility_id: "fac-chc-kalghatgi",
    facility_name: "CHC Kalghatgi",
    slot_start: isoHoursFromNow(5),
    slot_end: isoHoursFromNow(5.25),
    mode: "TELECONSULT",
    status: "BOOKED",
    reason: "Diabetes medication follow-up",
    booked_by_kind: "ASHA",
    referral_id: null,
    confirmation_status: "PENDING",
    created_at: isoDaysAgo(1),
  },
];

export const mockAvailability: AvailabilityRule[] = [
  { day_of_week: 0, start_time: "09:00", end_time: "13:00", slot_minutes: 15, mode: "IN_PERSON", active: true },
  { day_of_week: 1, start_time: "09:00", end_time: "13:00", slot_minutes: 15, mode: "IN_PERSON", active: true },
  { day_of_week: 2, start_time: "09:00", end_time: "13:00", slot_minutes: 15, mode: "IN_PERSON", active: true },
  { day_of_week: 3, start_time: "09:00", end_time: "13:00", slot_minutes: 15, mode: "IN_PERSON", active: true },
  { day_of_week: 4, start_time: "09:00", end_time: "13:00", slot_minutes: 15, mode: "IN_PERSON", active: true },
  { day_of_week: 5, start_time: "09:00", end_time: "12:30", slot_minutes: 15, mode: "TELECONSULT", active: true },
  { day_of_week: 6, start_time: "09:00", end_time: "12:00", slot_minutes: 15, mode: "IN_PERSON", active: false },
];

export function toConsultationAshaView(c: Consultation): ConsultationAshaView {
  return {
    id: c.id,
    patient_id: c.patient_id,
    doctor_name: c.doctor_name,
    diagnosis_text: c.diagnosis_text,
    advice_for_asha: c.advice_for_asha,
    follow_up_date: c.follow_up_date,
    prescription: c.prescription,
    signed_at: c.signed_at,
  };
}

export function buildReferralPacket(referral: Referral): ReferralPacket {
  const patient = mockPatients.find((p) => p.id === referral.patient_id) ?? mockPatients[0];
  const latestObs = mockObservations.filter((o) => o.patient_id === patient.id);
  const trends: Record<string, Observation[]> = {};
  for (const obs of latestObs) {
    if (!trends[obs.code]) trends[obs.code] = [];
    trends[obs.code].push(obs);
  }
  const latestEnc = mockEncounters.find((e) => e.patient_id === patient.id);

  return {
    referral_id: referral.id,
    created_at: referral.created_at,
    pdf_url: null,
    content: {
      reason_category: referral.reason_category,
      reason_text: referral.reason_text,
      urgency: referral.urgency,
      triage_summary: latestEnc?.triage ?? null,
      patient_summary: {
        health_id: patient.health_id,
        full_name: patient.full_name,
        age_years: patient.age_years,
        sex: patient.sex,
        village_name: patient.village_name,
        preferred_language: patient.preferences.preferred_language,
        allergies: patient.allergies,
        chronic_conditions: patient.chronic_conditions,
        current_medications: patient.current_medications,
        is_pregnant: patient.is_pregnant,
        gestation_weeks: patient.gestation_weeks,
      },
      latest_vitals: latestObs.slice(-6),
      vitals_trends: trends,
      recent_encounters: mockEncounters
        .filter((e) => e.patient_id === patient.id)
        .map((e) => ({
          id: e.id,
          type: e.type,
          occurred_at: e.occurred_at,
          notes: e.notes,
          performed_by_name: e.performed_by_name,
        })),
      recent_consultations: mockConsultations
        .filter((c) => c.patient_id === patient.id)
        .map((c) => ({
          id: c.id,
          diagnosis_text: c.diagnosis_text,
          advice_for_asha: c.advice_for_asha,
          signed_at: c.signed_at,
        })),
      asha_contact: mockAshaRef,
    },
  };
}

function generateId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function generateCode8(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  let out = "";
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export const handlers: Record<string, MockHandler> = {
  "GET /villages": () => mockVillages,

  "GET /facilities": () => mockFacilities,

  "GET /doctors": () => mockDoctors,

  "GET /asha/today": (): AshaToday => ({
    tasks: mockTasks,
    high_risk_patients: mockPatients.filter((p) => p.is_pregnant || p.chronic_conditions.length > 0),
    recent_referrals: mockReferrals,
    unread_notifications: 2,
  }),

  "PATCH /tasks/{id}": ({ params, body }) => {
    const req = body as TaskUpdate;
    const task = mockTasks.find((t) => t.id === params.id);
    if (!task) {
      throw new ApiClientError("NOT_FOUND", "Task not found", 404, "mock");
    }
    task.status = req.status;
    return task;
  },

  "GET /asha/patients": ({ query }) => {
    const q = (query.get("q") ?? "").trim().toLowerCase();
    if (!q) return mockPatients;
    return mockPatients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.health_id.toLowerCase().includes(q) ||
        (p.village_name ?? "").toLowerCase().includes(q),
    );
  },

  "POST /patients": ({ body }) => {
    const req = body as CreatePatientRequest;
    const village = mockVillages.find((v) => v.id === req.village_id);
    const id = generateId("pat");
    const healthId = `SH-${req.full_name.replace(/[^a-zA-Z]/g, "").slice(0, 6).toUpperCase() || "NEW"}-${Math.floor(10 + Math.random() * 89)}`;
    const now = new Date().toISOString();
    const patient: Patient = {
      id,
      health_id: healthId,
      owner_user_id: null,
      guardian_patient_id: null,
      full_name: req.full_name,
      dob: req.dob ?? null,
      age_years: req.age_years ?? null,
      sex: req.sex,
      phone_masked: req.phone ? `${req.phone.slice(0, 5)}****${req.phone.slice(-2)}` : null,
      blood_group: req.blood_group ?? null,
      village_id: req.village_id,
      village_name: village?.name ?? null,
      allergies: req.allergies ?? [],
      chronic_conditions: req.chronic_conditions ?? [],
      current_medications: req.current_medications ?? [],
      is_pregnant: Boolean(req.is_pregnant),
      gestation_weeks: req.is_pregnant ? (req.gestation_weeks ?? null) : null,
      emergency_contact: req.emergency_contact ?? null,
      assigned_asha_user_id: "asha-sunita",
      preferences: {
        preferred_language: req.preferred_language ?? "en",
        has_smartphone: Boolean(req.has_smartphone),
        allow_ai_calls: Boolean(req.allow_ai_calls),
        allow_ai_calls_at: req.allow_ai_calls ? now : null,
        call_window_start: "09:00",
        call_window_end: "19:00",
        voice_gender_pref: "female",
        notify_push: Boolean(req.has_smartphone),
        notify_email: false,
      },
      created_at: now,
      updated_at: now,
    };
    mockPatients.unshift(patient);
    return patient;
  },

  "GET /patients/{id}": ({ params }) => {
    const p = mockPatients.find((item) => item.id === params.id);
    if (!p) throw new ApiClientError("NOT_FOUND", "Patient not found", 404, "mock");
    return p;
  },

  "GET /patients/{id}/summary": ({ params }): PatientSummary => {
    const patient = mockPatients.find((p) => p.id === params.id);
    if (!patient) throw new ApiClientError("NOT_FOUND", "Patient not found", 404, "mock");
    const activeGrant =
      mockGrants.find(
        (g) => g.patient_id === patient.id && !g.revoked_at && new Date(g.expires_at).getTime() > Date.now(),
      ) ?? null;

    return {
      patient,
      latest_vitals: mockObservations.filter((o) => o.patient_id === patient.id),
      recent_encounters: mockEncounters.filter((e) => e.patient_id === patient.id),
      recent_consultations: mockConsultations
        .filter((c) => c.patient_id === patient.id)
        .map(toConsultationAshaView),
      referrals: mockReferrals.filter((r) => r.patient_id === patient.id),
      upcoming_appointments: mockAppointments.filter(
        (a) => a.patient_id === patient.id && a.status !== "CANCELLED",
      ),
      assigned_asha: mockAshaRef,
      active_grant: activeGrant,
    };
  },

  "POST /patients/{id}/observations": ({ params, body }) => {
    const patient = mockPatients.find((p) => p.id === params.id);
    if (!patient) throw new ApiClientError("NOT_FOUND", "Patient not found", 404, "mock");
    const inputs = body as ObservationInput[];
    const now = new Date().toISOString();
    const created: Observation[] = inputs.map((inp) => ({
      id: generateId("obs"),
      patient_id: patient.id,
      encounter_id: null,
      code: inp.code,
      value_num: inp.value_num ?? null,
      value_text: inp.value_text ?? null,
      unit: inp.unit ?? OBSERVATION_UNITS[inp.code],
      observed_at: inp.observed_at ?? now,
      source: inp.source ?? "MANUAL",
      recorded_by_name: "Sunita Patil",
    }));
    mockObservations.push(...created);
    return created;
  },

  "POST /triage/assess": ({ body }) => {
    const inp = body as TriageInput;
    return evaluateTriage(inp);
  },

  "POST /encounters": ({ body }) => {
    const req = body as CreateEncounterRequest;
    const patient = mockPatients.find((p) => p.id === req.patient_id);
    if (!patient) throw new ApiClientError("NOT_FOUND", "Patient not found", 404, "mock");
    const encId = generateId("enc");
    const now = req.occurred_at ?? new Date().toISOString();
    const vitalsMap: Partial<Record<Observation["code"], number>> = {};
    const obsList: Observation[] = req.observations.map((o) => {
      if (typeof o.value_num === "number") {
        vitalsMap[o.code] = o.value_num;
      }
      return {
        id: generateId("obs"),
        patient_id: patient.id,
        encounter_id: encId,
        code: o.code,
        value_num: o.value_num ?? null,
        value_text: o.value_text ?? null,
        unit: o.unit ?? OBSERVATION_UNITS[o.code],
        observed_at: o.observed_at ?? now,
        source: o.source ?? "MANUAL",
        recorded_by_name: "Sunita Patil",
      };
    });
    mockObservations.push(...obsList);

    const lang: Lang = patient.preferences.preferred_language ?? "en";
    const triage = evaluateTriage({
      patient_id: patient.id,
      age_years: patient.age_years,
      sex: patient.sex,
      is_pregnant: patient.is_pregnant,
      gestation_weeks: patient.gestation_weeks,
      symptoms: req.symptoms,
      symptom_duration_days: req.symptom_duration_days ?? null,
      vitals: vitalsMap,
      notes: req.notes ?? null,
      language: lang,
    });

    const triageId = generateId("tri");
    if (triage.risk === "HIGH" || triage.risk === "EMERGENCY") {
      mockReviewQueue.unshift({
        id: triageId,
        patient_id: patient.id,
        patient_name: patient.full_name,
        patient_health_id: patient.health_id,
        encounter_id: encId,
        rules_version: triage.rules_version,
        risk: triage.risk,
        red_flags: triage.red_flags,
        conditions: triage.conditions,
        advice_text: triage.advice_text,
        refer: triage.refer,
        review_status: "PENDING",
        reviewer_notes: null,
        reviewed_by_name: null,
        reviewed_at: null,
        created_at: now,
      });
    }

    const enc: Encounter = {
      id: encId,
      patient_id: patient.id,
      type: req.type,
      performed_by_user_id: "asha-sunita",
      performed_by_name: "Sunita Patil",
      performed_by_role: "asha",
      facility_id: req.facility_id ?? null,
      occurred_at: now,
      notes: req.notes ?? null,
      observations: obsList,
      triage,
      triage_id: triageId,
      created_at: now,
    };
    mockEncounters.unshift(enc);
    return enc;
  },

  "GET /patients/{id}/encounters": ({ params }) => {
    return mockEncounters.filter((e) => e.patient_id === params.id);
  },

  "POST /referrals": ({ body }) => {
    const req = body as CreateReferralRequest;
    const patient = mockPatients.find((p) => p.id === req.patient_id);
    if (!patient) throw new ApiClientError("NOT_FOUND", "Patient not found", 404, "mock");
    if (!req.consent_confirmed) {
      throw new ApiClientError("CONFIRMATION_REQUIRED", "Patient consent is required", 400, "mock");
    }
    const facility = mockFacilities.find((f) => f.id === req.to_facility_id);
    const doctor = req.to_doctor_id ? mockDoctors.find((d) => d.user_id === req.to_doctor_id) : null;
    const now = new Date().toISOString();
    const isBooked = req.urgency !== "EMERGENCY";
    const referral: Referral = {
      id: generateId("ref"),
      patient_id: patient.id,
      patient_name: patient.full_name,
      patient_health_id: patient.health_id,
      triage_id: req.triage_id ?? null,
      from_user_id: "asha-sunita",
      from_asha_name: "Sunita Patil",
      to_facility_id: req.to_facility_id,
      to_facility_name: facility?.name ?? "PHC Garag",
      to_doctor_id: doctor?.user_id ?? null,
      to_doctor_name: doctor?.full_name ?? null,
      urgency: req.urgency,
      reason_category: req.reason_category,
      reason_text: req.reason_text,
      status: isBooked ? "BOOKED" : "CREATED",
      appointment_id: isBooked ? generateId("appt") : null,
      appointment_slot_start: isBooked ? isoHoursFromNow(req.urgency === "URGENT" ? 4 : 48) : null,
      doctor_response: null,
      advice_for_asha: null,
      created_at: now,
      acknowledged_at: null,
      responded_at: null,
      closed_at: null,
    };
    mockReferrals.unshift(referral);
    return referral;
  },

  "GET /asha/referrals": () => mockReferrals,

  "POST /access-codes": ({ body }): AccessCodeCreated => {
    const req = body as AccessCodeCreateRequest;
    const code = generateCode8();
    const redeemBy = isoHoursFromNow(24);
    const id = generateId("ac");
    mockAccessCodeSecrets.set(code, req.patient_id);
    mockAccessCodes.unshift({
      id,
      patient_id: req.patient_id,
      purpose: "GENERAL",
      restricted_doctor_id: req.restricted_doctor_id ?? null,
      restricted_facility_id: req.restricted_facility_id ?? null,
      redeem_by: redeemBy,
      redeemed_at: null,
      revoked_at: null,
      created_at: new Date().toISOString(),
    });
    return {
      id,
      patient_id: req.patient_id,
      code,
      qr_payload: JSON.stringify({ code, patient_id: req.patient_id }),
      redeem_by: redeemBy,
      purpose: "GENERAL",
    };
  },

  "GET /patients/{id}/access-codes": ({ params }) => {
    return mockAccessCodes.filter((c) => c.patient_id === params.id);
  },

  "POST /access-codes/{id}/revoke": ({ params }) => {
    const code = mockAccessCodes.find((c) => c.id === params.id);
    if (!code) throw new ApiClientError("NOT_FOUND", "Access code not found", 404, "mock");
    code.revoked_at = new Date().toISOString();
    return code;
  },

  "GET /patients/{id}/access-log": () => mockAccessLog,

  "POST /patients/{id}/grants/{grant_id}/revoke": ({ params }) => {
    const grant = mockGrants.find((g) => g.id === params.grant_id && g.patient_id === params.id);
    if (!grant) throw new ApiClientError("NOT_FOUND", "Grant not found", 404, "mock");
    grant.revoked_at = new Date().toISOString();
    return grant;
  },
};
