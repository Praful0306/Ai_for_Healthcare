import type { AssistantConfirmResponse, AssistantTextTurn, AssistantTurnResponse } from "@contracts";
import type { MockHandler } from "@/lib/http";

export const handlers: Record<string, MockHandler> = {
  "POST /assistant/turn": ({ body }): AssistantTurnResponse => {
    const req = (body as AssistantTextTurn | undefined) ?? { text: "" };
    const text = req.text || "Voice note";
    const lower = text.toLowerCase();
    const isEmergency =
      lower.includes("bleeding") || lower.includes("convulsion") || lower.includes("108");
    const isBooking = lower.includes("book") || lower.includes("reschedule") || lower.includes("cancel");

    return {
      session_id: "mock-session-1",
      transcript: text,
      reply_text: isEmergency
        ? "Emergency signs detected. Please call 108 immediately or go to the nearest CHC."
        : isBooking
          ? "I can schedule your clinic appointment with Dr. Prakash Patil tomorrow at 10:00 AM."
          : "Your next appointment with Dr. Prakash Patil at CHC Kalghatgi is scheduled tomorrow at 10:30 AM.",
      reply_audio_url: null,
      intent: isEmergency ? "EMERGENCY" : isBooking ? "BOOK_APPOINTMENT" : "NEXT_APPOINTMENT",
      emergency: isEmergency,
      requires_confirmation: isBooking,
      proposed_action: isBooking
        ? {
            action_id: "mock-action-1",
            kind: "BOOK_APPOINTMENT",
            summary: "Book Dr. Prakash Patil tomorrow at 10:00 AM",
            payload: {},
          }
        : null,
      triage: null,
      degraded_reason: null,
    };
  },

  "POST /assistant/confirm/{action_id}": (): AssistantConfirmResponse => ({
    ok: true,
    message: "Appointment confirmed.",
    appointment: null,
  }),
};
