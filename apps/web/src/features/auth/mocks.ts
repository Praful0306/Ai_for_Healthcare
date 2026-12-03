import type {
  AuthResponse,
  ChangePasswordRequest,
  CitizenOnboardingRequest,
  DoctorApplication,
  DoctorApplicationRequest,
  Facility,
  LoginRequest,
  Me,
  Notification,
  Ok,
  PreferencesUpdate,
  RegisterRequest,
  UsernameAvailability,
  Village,
} from "@contracts";
import { ApiClientError, getAccessToken, setAccessToken, type MockHandler } from "@/lib/http";

export const MOCK_VILLAGES: Village[] = [
  { id: "vil-garag", code: "VIL-01", name: "Garag", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-mugad", code: "VIL-02", name: "Mugad", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-amminabhavi", code: "VIL-03", name: "Amminabhavi", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-hebballi", code: "VIL-04", name: "Hebballi", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-kotur", code: "VIL-05", name: "Kotur", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
  { id: "vil-uppin", code: "VIL-06", name: "Uppin Betageri", block: "Dharwad", district: "Dharwad", state: "Karnataka" },
];

export const MOCK_FACILITIES: Facility[] = [
  {
    id: "fac-phc-garag",
    code: "PHC-GARAG",
    name: "PHC Garag",
    type: "PHC",
    ownership: "GOVT",
    district: "Dharwad",
    block: "Dharwad",
    address: "Garag Main Road, Dharwad",
    phone: "+918362400101",
  },
  {
    id: "fac-chc-kalghatgi",
    code: "CHC-KALGHATGI",
    name: "CHC Kalghatgi",
    type: "CHC",
    ownership: "GOVT",
    district: "Dharwad",
    block: "Kalghatgi",
    address: "Kalghatgi Taluk Hospital",
    phone: "+918370284102",
  },
  {
    id: "fac-dh-dharwad",
    code: "DH-DHARWAD",
    name: "DH Dharwad",
    type: "DH",
    ownership: "GOVT",
    district: "Dharwad",
    block: "Dharwad",
    address: "District Hospital, Dharwad",
    phone: "+918362447100",
  },
  {
    id: "fac-hubballi-clinic",
    code: "PVT-HUB-01",
    name: "Hubballi City Clinic",
    type: "PRIVATE_CLINIC",
    ownership: "PRIVATE",
    district: "Dharwad",
    block: "Hubballi",
    address: "Vidyanagar, Hubballi",
    phone: "+918362372200",
  },
];

interface MockUserRecord {
  password: string;
  me: Me;
}

const DEFAULT_PREFS = {
  preferred_language: "en" as const,
  has_smartphone: true,
  allow_ai_calls: true,
  allow_ai_calls_at: "2026-12-01T08:00:00Z",
  call_window_start: "09:00",
  call_window_end: "19:00",
  voice_gender_pref: "female" as const,
  notify_push: true,
  notify_email: false,
};

export const mockUsers: MockUserRecord[] = [
  {
    password: "Admin@12345",
    me: {
      id: "usr-admin-1",
      role: "admin",
      status: "ACTIVE",
      username: "admin",
      public_code: "AD-0001-0001",
      email: "admin@demo.sahayak",
      phone_masked: "+9190******00",
      full_name: "District Admin",
      must_change_password: false,
      onboarding_complete: true,
      doctor_verification_status: null,
      preferences: { ...DEFAULT_PREFS },
      self_patient_id: null,
      assigned_villages: [],
    },
  },
  {
    password: "Asha@12345",
    me: {
      id: "usr-asha-1",
      role: "asha",
      status: "ACTIVE",
      username: "sunita",
      public_code: "AS-1001-0001",
      email: null,
      phone_masked: "+9198******11",
      full_name: "Sunita Patil",
      must_change_password: false,
      onboarding_complete: true,
      doctor_verification_status: null,
      preferences: { ...DEFAULT_PREFS, preferred_language: "kn" },
      self_patient_id: null,
      assigned_villages: [MOCK_VILLAGES[0], MOCK_VILLAGES[1]],
    },
  },
  {
    password: "Doctor@12345",
    me: {
      id: "usr-doc-1",
      role: "doctor",
      status: "ACTIVE",
      username: "dr.patil",
      public_code: "DR-2041-9A2K",
      email: "dr.patil@demo.sahayak",
      phone_masked: "+9198******22",
      full_name: "Dr. Prakash Patil",
      must_change_password: false,
      onboarding_complete: true,
      doctor_verification_status: "APPROVED",
      preferences: { ...DEFAULT_PREFS },
      self_patient_id: null,
      assigned_villages: [],
    },
  },
  {
    password: "Doctor@12345",
    me: {
      id: "usr-doc-2",
      role: "doctor",
      status: "ACTIVE",
      username: "dr.meera",
      public_code: "DR-2042-7B3M",
      email: "dr.meera@demo.sahayak",
      phone_masked: "+9198******33",
      full_name: "Dr. Meera Kulkarni",
      must_change_password: false,
      onboarding_complete: true,
      doctor_verification_status: "PENDING",
      preferences: { ...DEFAULT_PREFS },
      self_patient_id: null,
      assigned_villages: [],
    },
  },
  {
    password: "Citizen@12345",
    me: {
      id: "usr-cit-1",
      role: "citizen",
      status: "ACTIVE",
      username: "lakshmi",
      public_code: "SH-8421-9K3P",
      email: "lakshmi@demo.sahayak",
      phone_masked: "+9190******01",
      full_name: "Lakshmi Devi",
      must_change_password: false,
      onboarding_complete: true,
      doctor_verification_status: null,
      preferences: {
        ...DEFAULT_PREFS,
        preferred_language: "kn",
        has_smartphone: false,
        allow_ai_calls: true,
      },
      self_patient_id: "pat-lakshmi-1",
      assigned_villages: [MOCK_VILLAGES[0]],
    },
  },
];

export const mockDoctorApps: DoctorApplication[] = [
  {
    user_id: "usr-doc-1",
    public_code: "DR-2041-9A2K",
    full_name: "Dr. Prakash Patil",
    email: "dr.patil@demo.sahayak",
    phone_masked: "+9198******22",
    registration_number: "KMC-88412",
    council: "Karnataka Medical Council",
    qualification: "MBBS, MD (General Medicine)",
    specialization: "General Medicine",
    years_experience: 11,
    languages: ["kn", "en", "hi"],
    practice_type: "GOVT",
    facility_id: "fac-chc-kalghatgi",
    facility_name: "CHC Kalghatgi",
    verification_status: "APPROVED",
    verified_at: "2026-11-28T10:00:00Z",
    decision_reason: "Verified on KMC register",
    created_at: "2026-11-27T09:00:00Z",
  },
  {
    user_id: "usr-doc-2",
    public_code: "DR-2042-7B3M",
    full_name: "Dr. Meera Kulkarni",
    email: "dr.meera@demo.sahayak",
    phone_masked: "+9198******33",
    registration_number: "KMC-94210",
    council: "Karnataka Medical Council",
    qualification: "MBBS, DGO",
    specialization: "Obstetrics & Gynaecology",
    years_experience: 7,
    languages: ["kn", "en"],
    practice_type: "PRIVATE",
    facility_id: "fac-hubballi-clinic",
    facility_name: "Hubballi City Clinic",
    verification_status: "PENDING",
    verified_at: null,
    decision_reason: null,
    created_at: "2026-12-01T11:30:00Z",
  },
];

export const mockNotifications: Notification[] = [
  {
    id: "not-1",
    title: "Appointment confirmed",
    body: "AI voice reminder confirmed your visit with Dr. Prakash Patil.",
    link: "/c/appointments",
    read_at: null,
    created_at: new Date(Date.now() - 45 * 60_000).toISOString(),
  },
  {
    id: "not-2",
    title: "ASHA visit logged",
    body: "Sunita Patil recorded your blood pressure and vitals.",
    link: "/c/records",
    read_at: null,
    created_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
  },
];

export function getActiveMockUser(): MockUserRecord {
  const token = getAccessToken();
  const userId = token?.replace("mock-token-", "");
  const found = mockUsers.find((u) => u.me.id === userId);
  if (!found) {
    throw new ApiClientError("AUTH_TOKEN_EXPIRED", "Not authenticated", 401, "mock");
  }
  return found;
}

function makeAuthResponse(user: MockUserRecord): AuthResponse {
  const token = `mock-token-${user.me.id}`;
  setAccessToken(token);
  return {
    access_token: token,
    token_type: "bearer",
    expires_in: 900,
    me: user.me,
  };
}

export const handlers: Record<string, MockHandler> = {
  "POST /auth/login": ({ body }) => {
    const req = body as LoginRequest;
    const rawId = req.identifier.trim().toLowerCase();
    const digitsOnly = rawId.replace(/[^a-z0-9]/g, "");
    const user = mockUsers.find(
      (u) =>
        u.me.email?.toLowerCase() === rawId ||
        u.me.username?.toLowerCase() === rawId ||
        u.me.public_code?.toLowerCase() === rawId ||
        u.me.public_code?.toLowerCase().replace(/[^a-z0-9]/g, "") === digitsOnly,
    );
    if (!user || user.password !== req.password) {
      throw new ApiClientError(
        "AUTH_INVALID_CREDENTIALS",
        "Invalid credentials",
        401,
        "mock-login",
      );
    }
    return makeAuthResponse(user);
  },

  "POST /auth/register": ({ body }) => {
    const req = body as RegisterRequest;
    if (req.username && mockUsers.some((u) => u.me.username === req.username)) {
      throw new ApiClientError("USERNAME_TAKEN", "Username taken", 409, "mock-reg");
    }
    const id = `usr-${Date.now()}`;
    const rec: MockUserRecord = {
      password: req.password,
      me: {
        id,
        role: req.intent,
        status: "ACTIVE",
        username: req.username ?? null,
        public_code: req.intent === "doctor" ? "DR-9999-DEMO" : null,
        email: req.email ?? null,
        phone_masked: req.phone ? "+9198******99" : null,
        full_name: req.full_name,
        must_change_password: false,
        onboarding_complete: req.intent !== "citizen",
        doctor_verification_status: null,
        preferences: {
          ...DEFAULT_PREFS,
          preferred_language: req.preferred_language ?? "en",
        },
        self_patient_id: null,
        assigned_villages: [],
      },
    };
    mockUsers.push(rec);
    return makeAuthResponse(rec);
  },

  "POST /auth/logout": (): Ok => ({ ok: true }),

  "GET /auth/me": () => getActiveMockUser().me,

  "POST /auth/change-password": ({ body }) => {
    const req = body as ChangePasswordRequest;
    const user = getActiveMockUser();
    if (user.password !== req.current_password) {
      throw new ApiClientError("AUTH_INVALID_CREDENTIALS", "Incorrect current password", 400, "mock");
    }
    user.password = req.new_password;
    user.me = { ...user.me, must_change_password: false, status: "ACTIVE" };
    return makeAuthResponse(user);
  },

  "GET /users/username-available": ({ query }): UsernameAvailability => {
    const u = (query.get("u") ?? "").trim().toLowerCase();
    const taken =
      u.length < 3 ||
      ["admin", "root", "support"].includes(u) ||
      mockUsers.some((rec) => rec.me.username?.toLowerCase() === u);
    return { username: u, available: !taken, reason: taken ? "unavailable" : null };
  },

  "POST /onboarding/citizen": ({ body }) => {
    const req = body as CitizenOnboardingRequest;
    const user = getActiveMockUser();
    const village = MOCK_VILLAGES.find((v) => v.id === req.village_id) ?? MOCK_VILLAGES[0];
    user.me = {
      ...user.me,
      username: req.username,
      full_name: req.full_name,
      public_code: user.me.public_code ?? "SH-4492-7M1X",
      onboarding_complete: true,
      self_patient_id: user.me.self_patient_id ?? "pat-lakshmi-1",
      assigned_villages: [village],
      preferences: {
        ...user.me.preferences,
        preferred_language: req.preferred_language,
        has_smartphone: req.has_smartphone,
        allow_ai_calls: req.allow_ai_calls,
        allow_ai_calls_at: req.allow_ai_calls ? new Date().toISOString() : null,
        voice_gender_pref: req.voice_gender_pref ?? "female",
        call_window_start: req.call_window_start ?? "09:00",
        call_window_end: req.call_window_end ?? "19:00",
      },
    };
    return user.me;
  },

  "PATCH /me/preferences": ({ body }) => {
    const req = body as PreferencesUpdate;
    const user = getActiveMockUser();
    user.me = {
      ...user.me,
      preferences: {
        ...user.me.preferences,
        ...req,
      },
    };
    return user.me;
  },

  "GET /facilities": ({ query }) => {
    const district = query.get("district");
    return MOCK_FACILITIES.filter((f) => !district || f.district === district);
  },

  "GET /villages": ({ query }) => {
    const q = (query.get("q") ?? "").toLowerCase();
    return MOCK_VILLAGES.filter((v) => !q || v.name.toLowerCase().includes(q));
  },

  "GET /doctor/application": () => {
    const user = getActiveMockUser();
    const app = mockDoctorApps.find((d) => d.user_id === user.me.id);
    if (!app) {
      throw new ApiClientError("NOT_FOUND", "No application submitted yet", 404, "mock");
    }
    return app;
  },

  "POST /doctor/application": ({ body }) => {
    const req = body as DoctorApplicationRequest;
    const user = getActiveMockUser();
    const fac = MOCK_FACILITIES.find((f) => f.id === req.facility_id);
    const app: DoctorApplication = {
      user_id: user.me.id,
      public_code: user.me.public_code ?? "DR-9999-DEMO",
      full_name: user.me.full_name,
      email: user.me.email,
      phone_masked: user.me.phone_masked,
      registration_number: req.registration_number,
      council: req.council,
      qualification: req.qualification,
      specialization: req.specialization,
      years_experience: req.years_experience,
      languages: req.languages,
      practice_type: req.practice_type,
      facility_id: req.facility_id,
      facility_name: fac?.name ?? null,
      verification_status: "PENDING",
      verified_at: null,
      decision_reason: null,
      created_at: new Date().toISOString(),
    };
    const idx = mockDoctorApps.findIndex((d) => d.user_id === user.me.id);
    if (idx >= 0) mockDoctorApps[idx] = app;
    else mockDoctorApps.push(app);
    user.me = { ...user.me, doctor_verification_status: "PENDING" };
    return app;
  },

  "GET /notifications": () => mockNotifications,

  "POST /notifications/{id}/read": ({ params }): Ok => {
    const n = mockNotifications.find((item) => item.id === params.id);
    if (n) n.read_at = new Date().toISOString();
    return { ok: true };
  },

  "POST /notifications/read-all": (): Ok => {
    const now = new Date().toISOString();
    mockNotifications.forEach((n) => {
      if (!n.read_at) n.read_at = now;
    });
    return { ok: true };
  },
};
