import type {
  AccessGrant,
  AppointmentStatusUpdate,
  CancelRequest,
  Consultation,
  CreateConsultationRequest,
  CreateTaskRequest,
  DoctorDashboard,
  PutAvailabilityRequest,
  RedeemRequest,
  RespondReferralRequest,
  ReviewRequest,
  Task,
  Urgency,
} from "@contracts";
import { ApiClientError, type MockHandler } from "@/lib/http";
import {
  buildReferralPacket,
  mockAccessCodeSecrets,
  mockAccessLog,
  mockAppointments,
  mockAshaRef,
  mockAvailability,
  mockConsultations,
  mockGrants,
  mockPatients,
  mockReferrals,
  mockReviewQueue,
  mockTasks,
} from "@/features/asha/mocks";

const URGENCY_RANK: Record<Urgency, number> = {
  EMERGENCY: 0,
  URGENT: 1,
  ROUTINE: 2,
};

let availabilityStore = [...mockAvailability];
let failedRedeemAttempts = 0;

function activeGrantsList(): AccessGrant[] {
  const now = Date.now();
  return mockGrants.filter((g) => !g.revoked_at && new Date(g.expires_at).getTime() > now);
}

export const handlers: Record<string, MockHandler> = {
  "GET /doctor/dashboard": (): DoctorDashboard => ({
    todays_appointments: mockAppointments.filter((a) => a.status !== "CANCELLED"),
    open_referrals: [...mockReferrals]
      .filter((r) => r.status !== "CLOSED" && r.status !== "CANCELLED")
      .sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency]),
    pending_reviews_count: mockReviewQueue.filter((r) => r.review_status === "PENDING").length,
    active_grants: activeGrantsList(),
  }),

  "GET /doctor/referrals": ({ query }) => {
    const status = query.get("status");
    const urgency = query.get("urgency");
    return [...mockReferrals]
      .filter((r) => (!status || r.status === status) && (!urgency || r.urgency === urgency))
      .sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency]);
  },

  "GET /referrals/{id}": ({ params }) => {
    const referral = mockReferrals.find((r) => r.id === params.id);
    if (!referral) throw new ApiClientError("NOT_FOUND", "Referral not found", 404, "mock");
    return referral;
  },

  "GET /referrals/{id}/packet": ({ params }) => {
    const referral = mockReferrals.find((r) => r.id === params.id);
    if (!referral) throw new ApiClientError("NOT_FOUND", "Referral not found", 404, "mock");
    return buildReferralPacket(referral);
  },

  "POST /referrals/{id}/acknowledge": ({ params }) => {
    const referral = mockReferrals.find((r) => r.id === params.id);
    if (!referral) throw new ApiClientError("NOT_FOUND", "Referral not found", 404, "mock");
    referral.status = "ACKNOWLEDGED";
    referral.acknowledged_at = new Date().toISOString();
    return referral;
  },

  "POST /referrals/{id}/open-record": ({ params }): AccessGrant => {
    const referral = mockReferrals.find((r) => r.id === params.id);
    if (!referral) throw new ApiClientError("NOT_FOUND", "Referral not found", 404, "mock");

    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 3_600_000);
    const grant: AccessGrant = {
      id: `grant-${Math.random().toString(36).slice(2, 9)}`,
      patient_id: referral.patient_id,
      patient_name: referral.patient_name,
      patient_health_id: referral.patient_health_id,
      doctor_user_id: "doc-patil",
      doctor_name: "Dr. Prakash Patil",
      facility_name: referral.to_facility_name,
      via: "REFERRAL_CODE",
      starts_at: now.toISOString(),
      expires_at: expires.toISOString(),
      revoked_at: null,
      reason: `Referral ${referral.id}`,
    };
    mockGrants.unshift(grant);
    mockAccessLog.unshift({
      id: `alog-${Math.random().toString(36).slice(2, 9)}`,
      actor_name: "Dr. Prakash Patil",
      actor_role: "doctor",
      action: "PATIENT_VIEW",
      via: "REFERRAL_CODE",
      occurred_at: now.toISOString(),
    });
    if (referral.status === "CREATED" || referral.status === "BOOKED") {
      referral.status = "ACKNOWLEDGED";
      referral.acknowledged_at = now.toISOString();
    }
    return grant;
  },

  "POST /referrals/{id}/respond": ({ params, body }) => {
    const req = body as RespondReferralRequest;
    const referral = mockReferrals.find((r) => r.id === params.id);
    if (!referral) throw new ApiClientError("NOT_FOUND", "Referral not found", 404, "mock");
    referral.doctor_response = req.doctor_response;
    referral.advice_for_asha = req.advice_for_asha ?? null;
    referral.responded_at = new Date().toISOString();
    referral.status = "SEEN";

    if (req.follow_up_in_days && req.follow_up_in_days > 0) {
      const due = new Date(Date.now() + req.follow_up_in_days * 86_400_000)
        .toISOString()
        .slice(0, 10);
      mockTasks.unshift({
        id: `task-${Math.random().toString(36).slice(2, 9)}`,
        assignee_user_id: "asha-sunita",
        patient_id: referral.patient_id,
        patient_name: referral.patient_name,
        type: "FOLLOW_UP",
        title: req.advice_for_asha || `Follow up referral for ${referral.patient_name}`,
        due_date: due,
        priority: 1,
        status: "PENDING",
        source: "DOCTOR",
        created_at: new Date().toISOString(),
      });
    }
    return referral;
  },

  "POST /referrals/{id}/close": ({ params }) => {
    const referral = mockReferrals.find((r) => r.id === params.id);
    if (!referral) throw new ApiClientError("NOT_FOUND", "Referral not found", 404, "mock");
    referral.status = "CLOSED";
    referral.closed_at = new Date().toISOString();
    return referral;
  },

  "POST /doctor/access/redeem": ({ body }): AccessGrant => {
    const req = body as RedeemRequest;
    const normalized = req.code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (failedRedeemAttempts >= 5) {
      throw new ApiClientError(
        "ACCESS_CODE_RATE_LIMITED",
        "Too many invalid access code attempts",
        429,
        "mock",
      );
    }
    const patientId = mockAccessCodeSecrets.get(normalized);
    if (!patientId) {
      failedRedeemAttempts += 1;
      throw new ApiClientError(
        "ACCESS_CODE_INVALID",
        "Access code is invalid or expired",
        400,
        "mock",
      );
    }
    failedRedeemAttempts = 0;
    const patient = mockPatients.find((p) => p.id === patientId) ?? mockPatients[0];
    const now = new Date();
    const grant: AccessGrant = {
      id: `grant-${Math.random().toString(36).slice(2, 9)}`,
      patient_id: patient.id,
      patient_name: patient.full_name,
      patient_health_id: patient.health_id,
      doctor_user_id: "doc-patil",
      doctor_name: "Dr. Prakash Patil",
      facility_name: "CHC Kalghatgi",
      via: "CODE",
      starts_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 24 * 3_600_000).toISOString(),
      revoked_at: null,
      reason: null,
    };
    mockGrants.unshift(grant);
    return grant;
  },

  "GET /doctor/grants": () => activeGrantsList(),

  "GET /patients/{id}/consultations": ({ params }) => {
    return mockConsultations.filter((c) => c.patient_id === params.id);
  },

  "POST /consultations": ({ body }): Consultation => {
    const req = body as CreateConsultationRequest;
    const now = new Date().toISOString();
    const cons: Consultation = {
      id: `cons-${Math.random().toString(36).slice(2, 9)}`,
      patient_id: req.patient_id,
      doctor_user_id: "doc-patil",
      doctor_name: "Dr. Prakash Patil",
      doctor_reg_number: "KMC-44981",
      subjective: req.subjective,
      objective: req.objective,
      assessment: req.assessment,
      plan: req.plan,
      diagnosis_text: req.diagnosis_text,
      advice_for_asha: req.advice_for_asha ?? null,
      follow_up_date: req.follow_up_date ?? null,
      prescription: req.prescription,
      signed_at: now,
      created_at: now,
    };
    mockConsultations.unshift(cons);
    if (req.follow_up_date) {
      const patient = mockPatients.find((p) => p.id === req.patient_id);
      mockTasks.unshift({
        id: `task-${Math.random().toString(36).slice(2, 9)}`,
        assignee_user_id: "asha-sunita",
        patient_id: req.patient_id,
        patient_name: patient?.full_name ?? null,
        type: "FOLLOW_UP",
        title: req.advice_for_asha || `Follow-up check for ${patient?.full_name ?? "patient"}`,
        due_date: req.follow_up_date,
        priority: 2,
        status: "PENDING",
        source: "DOCTOR",
        created_at: now,
      });
    }
    return cons;
  },

  "GET /doctor/review-queue": () => mockReviewQueue,

  "POST /triage/{id}/review": ({ params, body }) => {
    const req = body as ReviewRequest;
    const item = mockReviewQueue.find((r) => r.id === params.id);
    if (!item) throw new ApiClientError("NOT_FOUND", "Triage assessment not found", 404, "mock");
    item.review_status =
      req.decision === "AGREED"
        ? "AGREED"
        : req.decision === "MODIFIED"
          ? "MODIFIED"
          : "ESCALATED";
    item.reviewer_notes = req.notes ?? null;
    if (req.override_risk) {
      item.risk = req.override_risk;
    }
    item.reviewed_by_name = "Dr. Prakash Patil";
    item.reviewed_at = new Date().toISOString();
    return item;
  },

  "GET /doctor/appointments": () => mockAppointments,

  "PATCH /appointments/{id}": ({ params, body }) => {
    const req = body as AppointmentStatusUpdate;
    const appt = mockAppointments.find((a) => a.id === params.id);
    if (!appt) throw new ApiClientError("NOT_FOUND", "Appointment not found", 404, "mock");
    appt.status = req.status;
    return appt;
  },

  "POST /appointments/{id}/cancel": ({ params, body }) => {
    const req = body as CancelRequest;
    const appt = mockAppointments.find((a) => a.id === params.id);
    if (!appt) throw new ApiClientError("NOT_FOUND", "Appointment not found", 404, "mock");
    appt.status = "CANCELLED";
    if (req?.reason) appt.reason = req.reason;
    return appt;
  },

  "GET /doctor/availability": () => availabilityStore,

  "PUT /doctor/availability": ({ body }) => {
    const req = body as PutAvailabilityRequest;
    availabilityStore = [...req.rules];
    return availabilityStore;
  },

  "GET /doctor/ashas": () => [mockAshaRef],

  "POST /tasks": ({ body }): Task => {
    const req = body as CreateTaskRequest;
    const patient = mockPatients.find((p) => p.id === req.patient_id);
    const task: Task = {
      id: `task-${Math.random().toString(36).slice(2, 9)}`,
      assignee_user_id: "asha-sunita",
      patient_id: req.patient_id,
      patient_name: patient?.full_name ?? null,
      type: req.type,
      title: req.title,
      due_date: req.due_date,
      priority: req.priority ?? 2,
      status: "PENDING",
      source: "DOCTOR",
      created_at: new Date().toISOString(),
    };
    mockTasks.unshift(task);
    return task;
  },
};
