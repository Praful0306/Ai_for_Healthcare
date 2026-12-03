import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TriageResult } from "@contracts";
import { RiskBanner } from "@/components/common/RiskBanner";

const EMERGENCY_RESULT: TriageResult = {
  rules_version: "2026.12.0",
  risk: "EMERGENCY",
  refer: true,
  recommended_urgency: "EMERGENCY",
  red_flags: ["Suspected Pre-eclampsia"],
  conditions: [],
  advice_key: "preeclampsia",
  advice_text: "Immediate referral to CHC/DH required.",
  asha_actions: ["Escort patient immediately"],
  asha_kit_medicines: [],
  self_care: [],
  call_108: true,
  disclaimer: "Clinical decision support only.",
  llm_explanation: null,
};

describe("RiskBanner", () => {
  it("renders emergency badge, red flag, and 108 call action", () => {
    render(<RiskBanner result={EMERGENCY_RESULT} />);
    expect(screen.getAllByText(/Emergency/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Suspected Pre-eclampsia")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /108/i })).toHaveAttribute("href", "tel:108");
  });
});
