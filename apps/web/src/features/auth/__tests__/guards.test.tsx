import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Me } from "@contracts";
import { resolvePostLoginPath } from "@/features/auth/LoginForm";

const baseMe: Me = {
  id: "u1",
  role: "citizen",
  status: "ACTIVE",
  username: "lakshmi",
  public_code: "SH-1234-5678",
  email: "lakshmi@demo.sahayak",
  phone_masked: "+9190******01",
  full_name: "Lakshmi",
  must_change_password: false,
  onboarding_complete: true,
  doctor_verification_status: null,
  preferences: {
    preferred_language: "kn",
    has_smartphone: false,
    allow_ai_calls: true,
    allow_ai_calls_at: null,
    call_window_start: "09:00",
    call_window_end: "19:00",
    voice_gender_pref: "female",
    notify_push: true,
    notify_email: false,
  },
  self_patient_id: "pat-1",
  assigned_villages: [],
};

describe("Auth routing & post-login resolution", () => {
  it("routes invited users to /change-password first", () => {
    expect(resolvePostLoginPath({ ...baseMe, role: "asha", must_change_password: true })).toBe(
      "/change-password",
    );
  });

  it("routes un-onboarded citizen to /onboarding", () => {
    expect(resolvePostLoginPath({ ...baseMe, onboarding_complete: false })).toBe("/onboarding");
  });

  it("routes pending doctor to /doctor/status and approved doctor to /d", () => {
    expect(
      resolvePostLoginPath({
        ...baseMe,
        role: "doctor",
        doctor_verification_status: "PENDING",
      }),
    ).toBe("/doctor/status");

    expect(
      resolvePostLoginPath({
        ...baseMe,
        role: "doctor",
        doctor_verification_status: "APPROVED",
      }),
    ).toBe("/d");
  });

  it("renders routes inside MemoryRouter cleanly", () => {
    render(
      <MemoryRouter initialEntries={["/test"]}>
        <Routes>
          <Route path="/test" element={<div>Router OK</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Router OK")).toBeInTheDocument();
  });
});
