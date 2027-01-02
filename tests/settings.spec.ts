import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";

test.describe("Settings", () => {
  test("unauthenticated access redirects to login", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/login/);
  });

  test("settings page renders with all profile fields", async ({ page }) => {
    await login(page);
    await page.goto("/settings");
    await expect(page).toHaveTitle(/Settings/);
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByLabel("First name")).toBeVisible();
    await expect(page.getByLabel("Last name")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  });

  test("username field is required", async ({ page }) => {
    await login(page);
    await page.goto("/settings");
    await page.getByLabel("Username").clear();
    const submit = page.getByRole("button", { name: "Save changes" });
    await submit.click();
    // Scope to this form: the closed feedback <dialog> has its own required (so :invalid) inputs.
    await expect(page.locator("form", { has: submit }).locator("input:invalid").first()).toBeVisible();
  });

  test("can update profile and see success message", async ({ page }) => {
    await login(page);
    await page.goto("/settings");
    await page.getByLabel("Username").fill("testuser");
    await page.getByLabel("First name").fill("Test");
    await page.getByLabel("Last name").fill("User");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Profile updated.")).toBeVisible();
  });

  test("a rejected value shows a readable message that names the field", async ({ page }) => {
    await login(page);
    await page.goto("/settings");
    const firstName = page.getByLabel("First name");
    await expect(firstName).toHaveAttribute("maxlength", "100");
    // Get past the browser's limit to reach the API's.
    await firstName.evaluate((input) => input.removeAttribute("maxlength"));
    await firstName.fill("a".repeat(101));
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/^First name: .*at most 100 characters$/)).toBeVisible();
  });

  test("settings nav link is visible in app header", async ({ page }) => {
    await login(page);
    await page.goto("/gardens");
    const settingsLink = page.getByRole("link", { name: /testuser|Test User/ });
    await expect(settingsLink).toBeVisible();
    await settingsLink.click();
    await expect(page).toHaveURL(/settings/);
  });
});
