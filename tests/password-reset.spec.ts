import { test, expect, type Page } from "@playwright/test";
import { login, submitLogin } from "./helpers/auth";
import {
  EXPIRED_RESET_TOKEN,
  FIXTURE_PASSWORD,
  OWNER_EMAIL,
  singleUse,
  skipWithoutFixtures,
} from "./helpers/fixtures";

// Passes the API's zxcvbn check, so a rejection is about the token.
const NEW_PASSWORD = "changed-Trowel-Pass-456!";

async function submitReset(page: Page, token: string) {
  await page.goto(`/auth/reset-password?token=${encodeURIComponent(token)}`);
  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await page.getByLabel("Confirm password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Set new password" }).click();
}

test.describe("Password reset", () => {
  test("forgot password doesn't reveal whether an account exists", async ({ page }) => {
    skipWithoutFixtures();
    const pages: string[] = [];
    for (const email of [OWNER_EMAIL, "nobody@example.com"]) {
      await page.goto("/auth/forgot-password");
      await page.getByLabel("Email").fill(email);
      await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByText(/If an account exists for that email/)).toBeVisible();
      pages.push(await page.locator("body").innerText());
    }
    expect(pages[0]).toBe(pages[1]);
  });

  test("a reset replaces the password and uses up the token", async ({ page }) => {
    skipWithoutFixtures();
    const { email, token } = singleUse("reset");

    await submitReset(page, token);
    await expect(page.getByText("Your password has been reset successfully.")).toBeVisible();

    await page.goto("/auth/login");
    await submitLogin(page, email, FIXTURE_PASSWORD);
    await expect(page.getByText("Invalid email or password")).toBeVisible();

    await login(page, email, NEW_PASSWORD);
    await expect(page).toHaveTitle(/My Gardens/);

    await submitReset(page, token);
    await expect(page.getByText("Invalid or expired reset token")).toBeVisible();
  });

  test("an invalid token shows an error", async ({ page }) => {
    await submitReset(page, "not-a-real-token");
    await expect(page.getByText("Invalid or expired reset token")).toBeVisible();
  });

  test("an expired token shows an error", async ({ page }) => {
    skipWithoutFixtures();
    await submitReset(page, EXPIRED_RESET_TOKEN);
    await expect(page.getByText("Invalid or expired reset token")).toBeVisible();
  });
});
