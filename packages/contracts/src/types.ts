/* FROZEN CONTRACT — Sahayak AI TypeScript types & constants (CONTRACTS.md v1) */

export type Role = "citizen" | "asha" | "doctor" | "admin";
export type ActorRole = Role | "system" | "voice";
export type Lang = "kn" | "hi" | "en";
export type UserStatus = "INVITED" | "ACTIVE" | "LOCKED" | "DEACTIVATED";
export type DoctorVerificationStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type PracticeType = "GOVT" | "PRIVATE";
export type FacilityType = "SC" | "PHC" | "CHC" | "DH" | "MC" | "PRIVATE_CLINIC" | "PRIVATE_HOSPITAL";
export type VoiceGenderPref = "female" | "male" | "none";
export type Sex = "M" | "F" | "O";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "EMERGENCY";
export type Urgency = "EMERGENCY" | "URGENT" | "ROUTINE";
export type ReferralStatus = "CREATED" | "ACKNOWLEDGED" | "BOOKED" | "SEEN" | "CLOSED" | "CANCELLED";
export type ReasonCategory =
  | "SUSPECTED_PREECLAMPSIA"
  | "HIGH_FEVER"
  | "NEWBORN_DANGER"
  | "LAB_ABNORMALITY"
  | "RESPIRATORY_DISTRESS"
  | "SEVERE_ANAEMIA"
  | "OTHER";
export type ReviewStatus = "NOT_REQUIRED" | "PENDING" | "AGREED" | "MODIFIED" | "ESCALATED";
export type EncounterType =
  | "ASHA_HOME_VISIT"
  | "SELF_REPORT"
  | "OPD"
  | "TELECONSULT"
  | "ANC"
  | "IMMUNIZATION";
export type ObservationSource = "MANUAL" | "OCR" | "DEVICE";
export type AccessGrantVia = "CODE" | "REFERRAL_CODE" | "APPOINTMENT" | "BREAK_GLASS" | "EXTENSION";
export type AccessCodePurpose = "GENERAL" | "REFERRAL";
export type AppointmentStatus =
  | "BOOKED"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";
export type AppointmentMode = "IN_PERSON" | "TELECONSULT";
export type BookedByKind = "CITIZEN" | "ASHA" | "DOCTOR" | "AUTOMATION" | "VOICE_AGENT";
export type ConfirmationStatus = "PENDING" | "CONFIRMED_BY_PATIENT" | "NO_RESPONSE";
export type TaskType =
  | "ANC_DUE"
  | "VACCINE_DUE"
  | "FOLLOW_UP"
  | "REFERRAL_CHECK"
  | "HIGH_RISK_VISIT"
  | "REMIND_PATIENT"
  | "CUSTOM";
export type TaskStatus = "PENDING" | "DONE" | "CANCELLED";
export type TaskSource = "AUTO" | "DOCTOR" | "MANUAL" | "AUTOMATION";
export type MessageJobStatus =
  | "PLANNED"
  | "IN_PROGRESS"
  | "DELIVERED"
  | "ACKED"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";
export type VoiceMode = "simulate" | "live";
export type VoiceCallStatus =
  | "QUEUED"
  | "DISPATCHED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "NO_ANSWER"
  | "BUSY"
  | "FAILED"
  | "VOICEMAIL"
  | "CANCELED"
  | "FAILED_NO_WEBHOOK"
  | "SIMULATED";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_TOKEN_EXPIRED"
  | "AUTH_PASSWORD_CHANGE_REQUIRED"
  | "AUTH_TOTP_REQUIRED"
  | "AUTH_ACCOUNT_LOCKED"
  | "AUTH_ACCOUNT_DEACTIVATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "USERNAME_TAKEN"
  | "SLOT_TAKEN"
  | "DOCTOR_NOT_VERIFIED"
  | "ACCESS_CODE_INVALID"
  | "ACCESS_CODE_RATE_LIMITED"
  | "GRANT_EXPIRED"
  | "RATE_LIMITED"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE_TYPE"
  | "BUDGET_EXHAUSTED"
  | "PROVIDER_UNAVAILABLE"
  | "CONFIRMATION_REQUIRED"
  | "INTERNAL_ERROR";

export const OBSERVATION_CODES = [
  "bp_systolic",
  "bp_diastolic",
  "heart_rate",
  "temperature_c",
  "spo2",
  "resp_rate",
  "weight_kg",
  "height_cm",
  "muac_cm",
  "blood_glucose_random",
  "blood_glucose_fasting",
  "hemoglobin",
  "fetal_heart_rate",
  "fundal_height_cm",
  "urine_albumin",
  "urine_sugar",
  "platelets",
  "wbc",
  "creatinine",
] as const;

export type ObservationCode = (typeof OBSERVATION_CODES)[number];

export const OBSERVATION_UNITS: Record<ObservationCode, string> = {
  bp_systolic: "mmHg",
  bp_diastolic: "mmHg",
  heart_rate: "bpm",
  temperature_c: "°C",
  spo2: "%",
  resp_rate: "/min",
  weight_kg: "kg",
  height_cm: "cm",
  muac_cm: "cm",
  blood_glucose_random: "mg/dL",
  blood_glucose_fasting: "mg/dL",
  hemoglobin: "g/dL",
  fetal_heart_rate: "bpm",
  fundal_height_cm: "cm",
  urine_albumin: "+",
  urine_sugar: "+",
  platelets: "/µL",
  wbc: "/µL",
  creatinine: "mg/dL",
};

export const SYMPTOM_CODES = [
  "fever",
  "high_fever",
  "chills_rigors",
  "headache",
  "severe_headache",
  "blurred_vision",
  "swelling_face_hands",
  "vaginal_bleeding",
  "convulsions",
  "reduced_fetal_movement",
  "leaking_fluid",
  "cough",
  "cough_2_weeks",
  "night_sweats",
  "weight_loss",
  "hemoptysis",
  "shortness_of_breath",
  "chest_pain",
  "chest_indrawing",
  "retro_orbital_pain",
  "joint_pain",
  "rash",
  "bleeding_gums_nose",
  "watery_diarrhea",
  "rice_water_stool",
  "blood_in_stool",
  "vomiting",
  "persistent_vomiting",
  "abdominal_pain",
  "severe_abdominal_pain",
  "sunken_eyes",
  "pallor",
  "fatigue",
  "jaundice",
  "dark_urine",
  "altered_sensorium",
  "snakebite",
  "polyuria",
  "polydipsia",
  "tingling_feet",
  "loss_of_taste_smell",
  "sore_throat",
  "dizziness",
] as const;

export type SymptomCode = (typeof SYMPTOM_CODES)[number];

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown> | null;
  request_id: string;
}

export interface ApiError {
  error: ApiErrorBody;
}

export interface Ok {
  ok: boolean;
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface Meta {
  app: string;
  version: string;
  rules_version: string;
  languages: Lang[];
  features: {
    google_login: boolean;
    turnstile: boolean;
    voice_mode: VoiceMode;
    ai_mode: VoiceMode;
    push_enabled: boolean;
  };
}

export interface Preferences {
  preferred_language: Lang;
  has_smartphone: boolean;
  allow_ai_calls: boolean;
  allow_ai_calls_at: string | null;
  call_window_start: string;
  call_window_end: string;
  voice_gender_pref: VoiceGenderPref;
  notify_push: boolean;
  notify_email: boolean;
}

export interface PreferencesUpdate {
  preferred_language?: Lang;
  has_smartphone?: boolean;
  allow_ai_calls?: boolean;
  call_window_start?: string;
  call_window_end?: string;
  voice_gender_pref?: VoiceGenderPref;
  notify_push?: boolean;
  notify_email?: boolean;
}

export interface RegisterRequest {
  intent: "citizen" | "doctor";
  email?: string | null;
  username?: string | null;
  phone?: string | null;
  password: string;
  full_name: string;
  preferred_language?: Lang;
  turnstile_token?: string | null;
}

export interface LoginRequest {
  identifier: string;
  password: string;
  turnstile_token?: string | null;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface Me {
  id: string;
  role: Role;
  status: UserStatus;
  username: string | null;
  public_code: string | null;
  email: string | null;
  phone_masked: string | null;
  full_name: string;
  must_change_password: boolean;
  onboarding_complete: boolean;
  doctor_verification_status: DoctorVerificationStatus | null;
  preferences: Preferences;
  self_patient_id: string | null;
  assigned_villages: Village[];
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  me: Me;
}

export interface UsernameAvailability {
  username: string;
  available: boolean;
  reason: string | null;
}

export interface CitizenOnboardingRequest {
  preferred_language: Lang;
  username: string;
  full_name: string;
  dob?: string | null;
  age_years?: number | null;
  sex: Sex;
  phone: string;
  village_id: string;
  has_smartphone: boolean;
  allow_ai_calls: boolean;
  voice_gender_pref?: VoiceGenderPref;
  call_window_start?: string;
  call_window_end?: string;
}

export interface Facility {
  id: string;
  code: string;
  name: string;
  type: FacilityType;
  ownership: PracticeType;
  district: string;
  block: string | null;
  address: string | null;
  phone: string | null;
}

export interface Village {
  id: string;
  code: string;
  name: string;
  block: string | null;
  district: string;
  state: string;
}

export interface DoctorApplicationRequest {
  registration_number: string;
  council: string;
  qualification: string;
  specialization: string;
  years_experience: number;
  languages: Lang[];
  practice_type: PracticeType;
  facility_id: string;
  document_file_ids?: string[];
}

export interface DoctorApplication {
  user_id: string;
  public_code: string | null;
  full_name: string;
  email: string | null;
  phone_masked: string | null;
  registration_number: string;
  council: string;
  qualification: string;
  specialization: string;
  years_experience: number;
  languages: Lang[];
  practice_type: PracticeType;
  facility_id: string;
  facility_name: string | null;
  verification_status: DoctorVerificationStatus;
  verified_at: string | null;
  decision_reason: string | null;
  created_at: string;
}

export interface DecisionRequest {
  reason: string;
}

export interface DoctorPublic {
  user_id: string;
  public_code: string;
  full_name: string;
  qualification: string;
  specialization: string;
  years_experience: number;
  languages: Lang[];
  practice_type: PracticeType;
  facility_id: string;
  facility_name: string;
  district: string;
  verified: boolean;
}

export interface AshaSummary {
  user_id: string;
  public_code: string;
  full_name: string;
  status: UserStatus;
  phone_masked: string | null;
  phc_facility_id: string | null;
  phc_facility_name: string | null;
  supervisor_name: string | null;
  villages: Village[];
  created_at: string;
}

export interface AdminCreateAshaRequest {
  full_name: string;
  phone?: string | null;
  phc_facility_id: string;
  village_ids: string[];
  supervisor_name?: string | null;
  preferred_language?: Lang;
}

export interface CredentialSlip {
  slip_id: string;
  user_id: string;
  public_code: string;
  full_name: string;
  temporary_password: string;
  villages: string[];
  pdf_url: string;
  expires_at: string;
}

export interface AdminOverview {
  total_patients: number;
  total_ashas: number;
  approved_doctors: number;
  pending_doctors: number;
  active_grants: number;
  open_referrals: number;
  appointments_today: number;
  voice_minutes_used: number;
  voice_minutes_cap: number;
}

export interface AuditEntry {
  id: string;
  actor_user_id: string | null;
  actor_name: string | null;
  actor_role: ActorRole;
  action: string;
  entity_type: string;
  entity_id: string | null;
  patient_id: string | null;
  request_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Patient {
  id: string;
  health_id: string;
  owner_user_id: string | null;
  guardian_patient_id: string | null;
  full_name: string;
  dob: string | null;
  age_years: number | null;
  sex: Sex;
  phone_masked: string | null;
  blood_group: string | null;
  village_id: string;
  village_name: string | null;
  allergies: string[];
  chronic_conditions: string[];
  current_medications: string[];
  is_pregnant: boolean;
  gestation_weeks: number | null;
  emergency_contact: string | null;
  assigned_asha_user_id: string | null;
  preferences: Preferences;
  created_at: string;
  updated_at: string;
}

export interface CreatePatientRequest {
  full_name: string;
  dob?: string | null;
  age_years?: number | null;
  sex: Sex;
  phone?: string | null;
  blood_group?: string | null;
  village_id: string;
  allergies?: string[];
  chronic_conditions?: string[];
  current_medications?: string[];
  is_pregnant?: boolean;
  gestation_weeks?: number | null;
  emergency_contact?: string | null;
  preferred_language?: Lang;
  has_smartphone?: boolean;
  allow_ai_calls?: boolean;
}

export interface UpdatePatientRequest {
  full_name?: string;
  dob?: string | null;
  age_years?: number | null;
  phone?: string | null;
  blood_group?: string | null;
  allergies?: string[];
  chronic_conditions?: string[];
  current_medications?: string[];
  is_pregnant?: boolean;
  gestation_weeks?: number | null;
  emergency_contact?: string | null;
}

export interface ObservationInput {
  code: ObservationCode;
  value_num?: number | null;
  value_text?: string | null;
  unit?: string | null;
  observed_at?: string | null;
  source?: ObservationSource;
}

export interface Observation {
  id: string;
  patient_id: string;
  encounter_id: string | null;
  code: ObservationCode;
  value_num: number | null;
  value_text: string | null;
  unit: string;
  observed_at: string;
  source: ObservationSource;
  recorded_by_name: string | null;
}

export interface TriageInput {
  patient_id?: string | null;
  age_years?: number | null;
  sex?: Sex | null;
  is_pregnant?: boolean;
  gestation_weeks?: number | null;
  symptoms: SymptomCode[];
  symptom_duration_days?: number | null;
  vitals: Partial<Record<ObservationCode, number>>;
  notes?: string | null;
  language?: Lang;
}

export interface TriageConditionMatch {
  condition_id: string;
  name: string;
  score: number;
  matched_symptoms: string[];
  matched_vitals: string[];
}

export interface TriageLlmExplanation {
  explanation: string;
  questions_to_ask: string[];
  counselling_points: string[];
  model: string;
}

export interface TriageResult {
  rules_version: string;
  risk: RiskLevel;
  refer: boolean;
  recommended_urgency: Urgency;
  red_flags: string[];
  conditions: TriageConditionMatch[];
  advice_key: string;
  advice_text: string;
  asha_actions: string[];
  asha_kit_medicines: string[];
  self_care: string[];
  call_108: boolean;
  disclaimer: string;
  llm_explanation: TriageLlmExplanation | null;
}

export interface TriageAssessment {
  id: string;
  patient_id: string;
  patient_name: string | null;
  patient_health_id: string | null;
  encounter_id: string | null;
  rules_version: string;
  risk: RiskLevel;
  red_flags: string[];
  conditions: TriageConditionMatch[];
  advice_text: string;
  refer: boolean;
  review_status: ReviewStatus;
  reviewer_notes: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface ReviewRequest {
  decision: "AGREED" | "MODIFIED" | "ESCALATED";
  notes?: string | null;
  override_risk?: RiskLevel | null;
  follow_up_in_days?: number | null;
}

export interface CreateEncounterRequest {
  patient_id: string;
  type: EncounterType;
  facility_id?: string | null;
  occurred_at?: string | null;
  notes?: string | null;
  observations: ObservationInput[];
  symptoms: SymptomCode[];
  symptom_duration_days?: number | null;
}

export interface Encounter {
  id: string;
  patient_id: string;
  type: EncounterType;
  performed_by_user_id: string;
  performed_by_name: string;
  performed_by_role: Role;
  facility_id: string | null;
  occurred_at: string;
  notes: string | null;
  observations: Observation[];
  triage: TriageResult | null;
  triage_id: string | null;
  created_at: string;
}

export interface AshaRef {
  user_id: string;
  public_code: string;
  full_name: string;
  phone_masked: string | null;
  villages: string[];
}

export interface AccessCodeCreateRequest {
  patient_id: string;
  restricted_doctor_id?: string | null;
  restricted_facility_id?: string | null;
}

export interface AccessCodeCreated {
  id: string;
  patient_id: string;
  code: string;
  qr_payload: string;
  redeem_by: string;
  purpose: AccessCodePurpose;
}

export interface AccessCodeInfo {
  id: string;
  patient_id: string;
  purpose: AccessCodePurpose;
  restricted_doctor_id: string | null;
  restricted_facility_id: string | null;
  redeem_by: string;
  redeemed_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface RedeemRequest {
  code: string;
}

export interface AccessGrant {
  id: string;
  patient_id: string;
  patient_name: string | null;
  patient_health_id: string | null;
  doctor_user_id: string;
  doctor_name: string | null;
  facility_name: string | null;
  via: AccessGrantVia;
  starts_at: string;
  expires_at: string;
  revoked_at: string | null;
  reason: string | null;
}

export interface AccessLogEntry {
  id: string;
  actor_name: string;
  actor_role: ActorRole;
  action: string;
  via: string | null;
  occurred_at: string;
}

export interface BreakGlassRequest {
  health_id: string;
  reason: string;
}

export interface CreateReferralRequest {
  patient_id: string;
  triage_id?: string | null;
  to_facility_id: string;
  to_doctor_id?: string | null;
  urgency: Urgency;
  reason_category: ReasonCategory;
  reason_text: string;
  consent_confirmed: boolean;
}

export interface Referral {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_health_id: string;
  triage_id: string | null;
  from_user_id: string;
  from_asha_name: string;
  to_facility_id: string;
  to_facility_name: string;
  to_doctor_id: string | null;
  to_doctor_name: string | null;
  urgency: Urgency;
  reason_category: ReasonCategory;
  reason_text: string;
  status: ReferralStatus;
  appointment_id: string | null;
  appointment_slot_start: string | null;
  doctor_response: string | null;
  advice_for_asha: string | null;
  created_at: string;
  acknowledged_at: string | null;
  responded_at: string | null;
  closed_at: string | null;
}

export interface ReferralPacketContent {
  reason_category: ReasonCategory;
  reason_text: string;
  urgency: Urgency;
  triage_summary: TriageResult | null;
  patient_summary: {
    health_id: string;
    full_name: string;
    age_years: number | null;
    sex: Sex;
    village_name: string | null;
    preferred_language: Lang;
    allergies: string[];
    chronic_conditions: string[];
    current_medications: string[];
    is_pregnant: boolean;
    gestation_weeks: number | null;
  };
  latest_vitals: Observation[];
  vitals_trends: Record<string, Observation[]>;
  recent_encounters: Array<{
    id: string;
    type: EncounterType;
    occurred_at: string;
    notes: string | null;
    performed_by_name: string;
  }>;
  recent_consultations: Array<{
    id: string;
    diagnosis_text: string;
    advice_for_asha: string | null;
    signed_at: string | null;
  }>;
  asha_contact: AshaRef;
}

export interface ReferralPacket {
  referral_id: string;
  content: ReferralPacketContent;
  pdf_url: string | null;
  created_at: string;
}

export interface RespondReferralRequest {
  doctor_response: string;
  advice_for_asha?: string | null;
  follow_up_in_days?: number | null;
}

export interface PrescriptionItem {
  drug_name: string;
  dosage: string;
  frequency: string;
  duration_days: number;
  instructions?: string | null;
}

export interface CreateConsultationRequest {
  patient_id: string;
  referral_id?: string | null;
  appointment_id?: string | null;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  diagnosis_text: string;
  advice_for_asha?: string | null;
  follow_up_date?: string | null;
  book_follow_up?: boolean;
  prescription: PrescriptionItem[];
}

export interface Consultation {
  id: string;
  patient_id: string;
  doctor_user_id: string;
  doctor_name: string;
  doctor_reg_number: string | null;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  diagnosis_text: string;
  advice_for_asha: string | null;
  follow_up_date: string | null;
  prescription: PrescriptionItem[];
  signed_at: string;
  created_at: string;
}

export interface ConsultationAshaView {
  id: string;
  patient_id: string;
  doctor_name: string;
  diagnosis_text: string;
  advice_for_asha: string | null;
  follow_up_date: string | null;
  prescription: PrescriptionItem[];
  signed_at: string;
}

export interface Task {
  id: string;
  assignee_user_id: string;
  patient_id: string | null;
  patient_name: string | null;
  type: TaskType;
  title: string;
  due_date: string;
  priority: number;
  status: TaskStatus;
  source: TaskSource;
  created_at: string;
}

export interface TaskUpdate {
  status: TaskStatus;
}

export interface CreateTaskRequest {
  patient_id: string;
  type: TaskType;
  title: string;
  due_date: string;
  priority?: number;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Slot {
  doctor_user_id: string;
  facility_id: string;
  slot_start: string;
  slot_end: string;
  available: boolean;
}

export interface BookAppointmentRequest {
  patient_id: string;
  doctor_user_id: string;
  slot_start: string;
  mode?: AppointmentMode;
  reason?: string | null;
  referral_id?: string | null;
}

export interface Appointment {
  id: string;
  patient_id: string;
  patient_name: string;
  doctor_user_id: string;
  doctor_name: string;
  facility_id: string;
  facility_name: string;
  slot_start: string;
  slot_end: string;
  mode: AppointmentMode;
  status: AppointmentStatus;
  reason: string | null;
  booked_by_kind: BookedByKind;
  referral_id: string | null;
  confirmation_status: ConfirmationStatus;
  created_at: string;
}

export interface CancelRequest {
  reason?: string | null;
}

export interface RescheduleRequest {
  new_slot_start: string;
  reason?: string | null;
}

export interface AppointmentStatusUpdate {
  status: "CHECKED_IN" | "COMPLETED" | "NO_SHOW";
}

export interface AvailabilityRule {
  day_of_week: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  mode: AppointmentMode;
  active: boolean;
}

export interface PutAvailabilityRequest {
  rules: AvailabilityRule[];
}

export interface RequestCallRequest {
  patient_id: string;
  purpose?: string | null;
}

export interface PatientSummary {
  patient: Patient;
  latest_vitals: Observation[];
  recent_encounters: Encounter[];
  recent_consultations: (Consultation | ConsultationAshaView)[];
  referrals: Referral[];
  upcoming_appointments: Appointment[];
  assigned_asha: AshaRef | null;
  active_grant: AccessGrant | null;
}

export interface AshaToday {
  tasks: Task[];
  high_risk_patients: Patient[];
  recent_referrals: Referral[];
  unread_notifications: number;
}

export interface DoctorDashboard {
  todays_appointments: Appointment[];
  open_referrals: Referral[];
  pending_reviews_count: number;
  active_grants: AccessGrant[];
}

export interface VoiceBudget {
  total_minutes_cap: number;
  daily_minutes_cap: number;
  minutes_used_total: number;
  minutes_used_today: number;
  minutes_reserved: number;
  remaining_minutes: number;
  estimated_cost_inr: number;
  kill_switch: boolean;
  voice_mode: VoiceMode;
}

export interface VoiceBudgetUpdate {
  total_minutes_cap?: number;
  daily_minutes_cap?: number;
  kill_switch?: boolean;
}

export interface VoiceCall {
  id: string;
  patient_id: string | null;
  call_type: string;
  to_number_masked: string;
  language: Lang;
  status: VoiceCallStatus;
  duration_sec: number | null;
  billed_minutes: number;
  outcome: string | null;
  summary: string | null;
  needs_review: boolean;
  dispatched_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface TestCallRequest {
  to_number: string;
  language?: Lang;
  call_type?: string;
  scenario?: "CONFIRM" | "RESCHEDULE" | "NO_ANSWER" | "DANGER_SIGN" | "WRONG_PERSON" | "NO_WEBHOOK";
}

export interface MessageJob {
  id: string;
  kind: string;
  recipient_user_id: string | null;
  recipient_patient_id: string | null;
  priority: number;
  status: MessageJobStatus;
  attempts: number;
  last_error: string | null;
  not_before: string;
  created_at: string;
}

export interface AssistantTextTurn {
  patient_id?: string | null;
  text: string;
  language?: Lang;
}

export interface AssistantProposedAction {
  action_id: string;
  kind: "BOOK_APPOINTMENT" | "RESCHEDULE_APPOINTMENT" | "CANCEL_APPOINTMENT" | "NONE";
  summary: string;
  payload: Record<string, unknown>;
}

export interface AssistantTurnResponse {
  session_id: string;
  transcript: string;
  reply_text: string;
  reply_audio_url: string | null;
  intent: string;
  emergency: boolean;
  requires_confirmation: boolean;
  proposed_action: AssistantProposedAction | null;
  triage: TriageResult | null;
  degraded_reason: string | null;
}

export interface AssistantConfirmResponse {
  ok: boolean;
  message: string;
  appointment: Appointment | null;
}

export interface PushSubscribeRequest {
  endpoint: string;
  p256dh: string;
  auth: string;
}
