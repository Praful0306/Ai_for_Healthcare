import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import "@/lib/i18n-core";
import { CodeInput8 } from "@/features/doctor/components/CodeInput8";

describe("CodeInput8", () => {
  it("normalizes pasted hyphenated code to uppercase and submits 8 chars", () => {
    const onSubmit = vi.fn();
    render(<CodeInput8 onSubmit={onSubmit} />);

    const firstBox = screen.getAllByRole("textbox")[0];
    fireEvent.paste(firstBox, {
      clipboardData: { getData: () => "ab34-cd56" },
    });

    fireEvent.click(screen.getByRole("button", { name: /unlock/i }));
    expect(onSubmit).toHaveBeenCalledWith("AB34CD56");
  });
});
