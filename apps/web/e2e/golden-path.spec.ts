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
    await expect(page.getByText(/Emergency Kill Switch/i)).toBeVisible();

    await page.goto("/admin/audit");
    await expect(page.getByText(/PATIENT_VIEW/i).first()).toBeVisible();
  });

  test("Step 7 & 8: Citizen logs in, checks appointment + symptom check, and is blocked from /d and /admin", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.locator('input[autocomplete="username"]').fill("lakshmi@demo.sahayak");
    await page.locator('input[type="password"]').fill("Citizen@12345");
    await page.getByRole("button", { name: /Sign In/i }).click();

    await expect(page).toHaveURL(/\/c/);
    await expect(page.getByText("SH-8421-9K3P")).toBeVisible();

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
  });
});
