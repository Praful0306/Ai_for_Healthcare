import { expect, test } from "@playwright/test";

test.describe("Sahayak AI Golden Path & Security Guards", () => {
  test("Landing page renders hero, protocols, and role login navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/CARE/i);
    await expect(page.getByRole("link", { name: /Sign In/i }).first()).toBeVisible();
  });

  test("Step 1 & 9: Admin logs in, creates ASHA slip, approves doctor, checks Voice Centre & Audit", async ({
    page,
  }) => {
    await page.goto("/login?as=admin");
    await page.getByRole("tab", { name: /Admin/i }).click();
    await page.locator('input[autocomplete="username"]').fill("admin");
    await page.locator('input[type="password"]').fill("Admin@12345");
    await page.getByRole("button", { name: /Sign In/i }).click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText(/Total Patients/i)).toBeVisible();

    await page.goto("/admin/ashas");
    await page.getByRole("button", { name: /Create ASHA/i }).click();
    await page.locator("#asha-name").fill("Kavita ASHA");
    await page.getByRole("button", { name: /Issue Credentials/i }).click();
    await expect(page.getByText(/Credential Slip/i)).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/admin/doctors");
    const approveBtn = page.getByRole("button", { name: /Approve/i }).first();
    if (await approveBtn.isVisible()) {
      await approveBtn.click();
      await page.getByRole("button", { name: /Submit Decision/i }).click();
    }

    await page.goto("/admin/voice");
    await expect(page.getByText(/Emergency Kill Switch/i).first()).toBeVisible();

    await page.goto("/admin/audit");
    await expect(page.getByText(/AUTH_LOGIN|ASHA_CREATE|DOCTOR_APPROVE|PATIENT_VIEW/i).first()).toBeVisible();
  });

  test("Step 7 & 8: Citizen logs in, checks appointment + symptom check, and is blocked from /d and /admin", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator('input[autocomplete="username"]').fill("lakshmi@demo.sahayak");
    await page.locator('input[type="password"]').fill("Citizen@12345");
    await page.getByRole("button", { name: /Sign In/i }).click();

    await expect(page).toHaveURL(/\/c/);
    await expect(page.getByText(/SH-[0-9A-Z]{4}-[0-9A-Z]{4}/).first()).toBeVisible();

    // Role guard check (Step 8): citizen blocked from /d and /admin
    await page.goto("/d");
    await expect(page).toHaveURL(/\/c/);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/c/);

    // Symptom check emergency red flag check
    await page.goto("/c/check");
    await page.getByRole("button", { name: /Headache|ತಲೆನೋವು/i }).first().click();
    await page.getByRole("button", { name: /Blurred vision|ಮಸುಕಾದ ದೃಷ್ಟಿ/i }).first().click();
    await page.getByRole("button", { name: /Check Risk|ಅಪಾಯ ಪರಿಶೀಲಿಸಿ/i }).click();
    await expect(page.getByRole("status").first()).toBeVisible();

    await page.goto("/c/assistant");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("ASHA & Doctor live portal verification + mobile 375px check", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/login");
    await page.getByRole("tab", { name: /ASHA/i }).click();
    await page.locator('input[autocomplete="username"]').fill("AS-6076-5583");
    await page.locator('input[type="password"]').fill("Asha@12345");
    await page.getByRole("button", { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/a/);

    await page.goto("/a/patients");
    await expect(page.getByText(/Lakshmi/i).first()).toBeVisible();
    const hasOverflow = await page.evaluate(() => {
      const g = globalThis as unknown as {
        document: { documentElement: { scrollWidth: number } };
        innerWidth: number;
      };
      return g.document.documentElement.scrollWidth > g.innerWidth;
    });
    expect(hasOverflow).toBe(false);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("button", { name: /Sign out|ಲಾಗ್ ಔಟ್|लॉग आउट/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.locator('input[autocomplete="username"]').fill("dr.patil@demo.sahayak");
    await page.locator('input[type="password"]').fill("Doctor@12345");
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/d/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
