import type {
  AdminCreateAshaRequest,
  AdminOverview,
  AshaSummary,
  AuditEntry,
  CredentialSlip,
  DecisionRequest,
  MessageJob,
  Page,
  TestCallRequest,
  VoiceBudget,
  VoiceBudgetUpdate,
  VoiceCall,
} from "@contracts";
import { ApiClientError, type MockHandler } from "@/lib/http";
import {
  mockDoctorApps,
  MOCK_FACILITIES,
  mockUsers,
  MOCK_VILLAGES,
} from "@/features/auth/mocks";

export const mockAshas: AshaSummary[] = [
  {
    user_id: "usr-asha-1",
    public_code: "AS-1001-0001",
    full_name: "Sunita Patil",
    status: "ACTIVE",
    phone_masked: "+9198******11",
    phc_facility_id: MOCK_FACILITIES[0].id,
    phc_facility_name: MOCK_FACILITIES[0].name,
    supervisor_name: "Dr. Kavita Rao",
    villages: [MOCK_VILLAGES[0], MOCK_VILLAGES[1]],
    created_at: "2026-11-20T09:00:00Z",
  },
];

export const mockVoiceBudget: VoiceBudget = {
  total_minutes_cap: 1.5,
  daily_minutes_cap: 1.5,
  minutes_used_total: 0.42,
  minutes_used_today: 0.42,
  minutes_reserved: 0,
  remaining_minutes: 1.08,
  estimated_cost_inr: 2.3,
  kill_switch: false,
  voice_mode: "simulate",
};

export const mockVoiceCalls: VoiceCall[] = [
  {
    id: "vc-1",
    patient_id: "pat-lakshmi-1",
    call_type: "REMINDER_24H",
    to_number_masked: "+9190******01",
    language: "kn",
    status: "SIMULATED",
    duration_sec: 25,
    billed_minutes: 0.42,
    outcome: "CONFIRMED",
    summary: "Patient Lakshmi confirmed CHC Kalghatgi appointment in Kannada.",
    needs_review: false,
    dispatched_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
    ended_at: new Date(Date.now() - 3 * 3600_000 + 25_000).toISOString(),
    created_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
  },
];

export const mockJobs: MessageJob[] = [
  {
    id: "job-1",
    kind: "REMINDER_24H",
    recipient_user_id: "usr-cit-1",
    recipient_patient_id: "pat-lakshmi-1",
    priority: 1,
    status: "DELIVERED",
    attempts: 1,
    last_error: null,
    not_before: new Date(Date.now() - 3 * 3600_000).toISOString(),
    created_at: new Date(Date.now() - 4 * 3600_000).toISOString(),
  },
  {
    id: "job-2",
    kind: "APPT_CONFIRM",
    recipient_user_id: "usr-cit-1",
    recipient_patient_id: "pat-lakshmi-1",
    priority: 2,
    status: "PLANNED",
    attempts: 0,
    last_error: null,
    not_before: new Date(Date.now() + 3600_000).toISOString(),
    created_at: new Date(Date.now() - 1800_000).toISOString(),
  },
];

export const mockAudit: AuditEntry[] = [
  {
    id: "aud-1",
    actor_user_id: "usr-doc-1",
    actor_name: "Dr. Prakash Patil",
    actor_role: "doctor",
    action: "PATIENT_VIEW",
    entity_type: "patient",
    entity_id: "pat-lakshmi-1",
    patient_id: "pat-lakshmi-1",
    request_id: "req-91a2",
    metadata: { via: "APPOINTMENT" },
    created_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
  },
  {
    id: "aud-2",
    actor_user_id: "usr-admin-1",
    actor_name: "District Admin",
    actor_role: "admin",
    action: "DOCTOR_APPROVE",
    entity_type: "user",
    entity_id: "usr-doc-1",
    patient_id: null,
    request_id: "req-81b1",
    metadata: { reason: "Verified on KMC register" },
    created_at: new Date(Date.now() - 24 * 3600_000).toISOString(),
  },
];

export const handlers: Record<string, MockHandler> = {
  "GET /admin/overview": (): AdminOverview => ({
    total_patients: 20,
    total_ashas: mockAshas.length,
    approved_doctors: mockDoctorApps.filter((d) => d.verification_status === "APPROVED").length,
    pending_doctors: mockDoctorApps.filter((d) => d.verification_status === "PENDING").length,
    active_grants: 2,
    open_referrals: 1,
    appointments_today: 4,
    voice_minutes_used: mockVoiceBudget.minutes_used_total,
    voice_minutes_cap: mockVoiceBudget.total_minutes_cap,
  }),

  "GET /admin/doctors": ({ query }) => {
    const status = query.get("status");
    return mockDoctorApps.filter((d) => !status || d.verification_status === status);
  },

  "POST /admin/doctors/{user_id}/approve": ({ params, body }) => {
    const req = body as DecisionRequest;
    const doc = mockDoctorApps.find((d) => d.user_id === params.user_id);
    if (!doc) throw new ApiClientError("NOT_FOUND", "Doctor not found", 404, "mock");
    doc.verification_status = "APPROVED";
    doc.verified_at = new Date().toISOString();
    doc.decision_reason = req.reason;
    const u = mockUsers.find((rec) => rec.me.id === params.user_id);
    if (u) u.me.doctor_verification_status = "APPROVED";
    return doc;
  },

  "POST /admin/doctors/{user_id}/reject": ({ params, body }) => {
    const req = body as DecisionRequest;
    const doc = mockDoctorApps.find((d) => d.user_id === params.user_id);
    if (!doc) throw new ApiClientError("NOT_FOUND", "Doctor not found", 404, "mock");
    doc.verification_status = "REJECTED";
    doc.decision_reason = req.reason;
    const u = mockUsers.find((rec) => rec.me.id === params.user_id);
    if (u) u.me.doctor_verification_status = "REJECTED";
    return doc;
  },

  "POST /admin/doctors/{user_id}/suspend": ({ params, body }) => {
    const req = body as DecisionRequest;
    const doc = mockDoctorApps.find((d) => d.user_id === params.user_id);
    if (!doc) throw new ApiClientError("NOT_FOUND", "Doctor not found", 404, "mock");
    doc.verification_status = "SUSPENDED";
    doc.decision_reason = req.reason;
    const u = mockUsers.find((rec) => rec.me.id === params.user_id);
    if (u) u.me.doctor_verification_status = "SUSPENDED";
    return doc;
  },

  "GET /admin/ashas": () => mockAshas,

  "POST /admin/ashas": ({ body }): CredentialSlip => {
    const req = body as AdminCreateAshaRequest;
    const userId = `usr-asha-${Date.now()}`;
    const code = `AS-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const tempPw = "Sahayak#4829";
    const fac = MOCK_FACILITIES.find((f) => f.id === req.phc_facility_id);
    const vils = MOCK_VILLAGES.filter((v) => req.village_ids.includes(v.id));

    mockAshas.unshift({
      user_id: userId,
      public_code: code,
      full_name: req.full_name,
      status: "INVITED",
      phone_masked: req.phone ? "+9198******77" : null,
      phc_facility_id: req.phc_facility_id,
      phc_facility_name: fac?.name ?? null,
      supervisor_name: req.supervisor_name ?? null,
      villages: vils,
      created_at: new Date().toISOString(),
    });

    mockUsers.push({
      password: tempPw,
      me: {
        id: userId,
        role: "asha",
        status: "INVITED",
        username: null,
        public_code: code,
        email: null,
        phone_masked: req.phone ? "+9198******77" : null,
        full_name: req.full_name,
        must_change_password: true,
        onboarding_complete: true,
        doctor_verification_status: null,
        preferences: {
          preferred_language: req.preferred_language ?? "kn",
          has_smartphone: true,
          allow_ai_calls: true,
          allow_ai_calls_at: null,
          call_window_start: "09:00",
          call_window_end: "19:00",
          voice_gender_pref: "female",
          notify_push: true,
          notify_email: false,
        },
        self_patient_id: null,
        assigned_villages: vils,
      },
    });

    const slipId = `slip-${Date.now()}`;
    return {
      slip_id: slipId,
      user_id: userId,
      public_code: code,
      full_name: req.full_name,
      temporary_password: tempPw,
      villages: vils.map((v) => v.name),
      pdf_url: `/api/v1/admin/slips/${slipId}.pdf`,
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
  },

  "POST /admin/users/{user_id}/reset-password": ({ params }): CredentialSlip => {
    const asha = mockAshas.find((a) => a.user_id === params.user_id);
    const tempPw = "Reset#9271";
    const u = mockUsers.find((rec) => rec.me.id === params.user_id);
    if (u) {
      u.password = tempPw;
      u.me.must_change_password = true;
    }
    const slipId = `slip-${Date.now()}`;
    return {
      slip_id: slipId,
      user_id: params.user_id,
      public_code: asha?.public_code ?? "AS-0000-0000",
      full_name: asha?.full_name ?? "ASHA Worker",
      temporary_password: tempPw,
      villages: asha?.villages.map((v) => v.name) ?? [],
      pdf_url: `/api/v1/admin/slips/${slipId}.pdf`,
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
  },

  "GET /admin/audit": ({ query }): Page<AuditEntry> => {
    const patientId = (query.get("patient_id") ?? "").trim();
    const actorId = (query.get("actor_id") ?? "").trim();
    const items = mockAudit.filter(
      (a) =>
        (!patientId || a.patient_id === patientId) &&
        (!actorId || a.actor_user_id === actorId),
    );
    return { items, next_cursor: null };
  },

  "GET /admin/voice/summary": () => mockVoiceBudget,

  "PATCH /admin/voice/budget": ({ body }) => {
    const req = body as VoiceBudgetUpdate;
    Object.assign(mockVoiceBudget, req);
    mockVoiceBudget.remaining_minutes = Math.max(
      0,
      Number((mockVoiceBudget.total_minutes_cap - mockVoiceBudget.minutes_used_total).toFixed(2)),
    );
    return mockVoiceBudget;
  },

  "GET /admin/voice/calls": () => mockVoiceCalls,

  "POST /admin/voice/test-call": ({ body }): VoiceCall => {
    const req = body as TestCallRequest;
    if (mockVoiceBudget.kill_switch || mockVoiceBudget.remaining_minutes <= 0) {
      throw new ApiClientError("BUDGET_EXHAUSTED", "Voice budget exhausted or kill switch active", 402, "mock");
    }
    const call: VoiceCall = {
      id: `vc-${Date.now()}`,
      patient_id: null,
      call_type: req.call_type ?? "TEST_CALL",
      to_number_masked: "+9190******01",
      language: req.language ?? "kn",
      status: "SIMULATED",
      duration_sec: 18,
      billed_minutes: 0.3,
      outcome: req.scenario ?? "CONFIRM",
      summary: `Simulated ${req.scenario ?? "CONFIRM"} call completed in ${req.language ?? "kn"}.`,
      needs_review: req.scenario === "DANGER_SIGN" || req.scenario === "WRONG_PERSON",
      dispatched_at: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    mockVoiceCalls.unshift(call);
    mockVoiceBudget.minutes_used_total = Number((mockVoiceBudget.minutes_used_total + 0.3).toFixed(2));
    mockVoiceBudget.minutes_used_today = Number((mockVoiceBudget.minutes_used_today + 0.3).toFixed(2));
    mockVoiceBudget.remaining_minutes = Math.max(
      0,
      Number((mockVoiceBudget.total_minutes_cap - mockVoiceBudget.minutes_used_total).toFixed(2)),
    );
    return call;
  },

  "GET /admin/automation/jobs": ({ query }) => {
    const status = query.get("status");
    return mockJobs.filter((j) => !status || j.status === status);
  },

  "POST /admin/automation/jobs/{id}/retry": ({ params }) => {
    const job = mockJobs.find((j) => j.id === params.id);
    if (!job) throw new ApiClientError("NOT_FOUND", "Job not found", 404, "mock");
    job.status = "PLANNED";
    job.attempts += 1;
    return job;
  },

  "POST /admin/automation/jobs/{id}/cancel": ({ params }) => {
    const job = mockJobs.find((j) => j.id === params.id);
    if (!job) throw new ApiClientError("NOT_FOUND", "Job not found", 404, "mock");
    job.status = "CANCELLED";
    return job;
  },
};
