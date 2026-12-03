import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import "@/lib/i18n-core";
import { GrantCountdown } from "@/features/doctor/components/GrantCountdown";

describe("GrantCountdown", () => {
  it("transitions to expired state and fires onExpired when grant time elapses", () => {
    vi.useFakeTimers();
    const onExpired = vi.fn();
    const expiresAt = new Date(Date.now() + 2500).toISOString();

    render(
      <MemoryRouter>
        <GrantCountdown expiresAt={expiresAt} onExpired={onExpired} showExpiredCard />
      </MemoryRouter>,
    );

    expect(screen.getByRole("status")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3500);
    });

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    vi.useRealTimers();
  });
});
