import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";

test.describe("Auth", () => {
  test("login page renders and redirects authenticated users", async ({ page }) => {
    await page.goto("/auth/login");
    await expect(page).toHaveTitle(/Sign in/);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create one" })).toHaveCount(0);
    await expect(page.getByText("Registration is by invitation only.")).toBeVisible();
  });

  test("shows error on invalid credentials", async ({ page }) => {
    await page.goto("/auth/login");
    await page.getByLabel("Email").fill("wrong@example.com");
    await page.getByLabel("Password").fill("wrongpassword");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator('.text-red-700')).toBeVisible();
  });

  test("shows error when fields are empty", async ({ page }) => {
    await page.goto("/auth/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    // HTML5 validation or server-side error
    await expect(page.locator('input:invalid').first()).toBeVisible();
  });

  test("register without an invitation shows invite-only message and no form", async ({ page }) => {
    await page.goto("/auth/register");
    await expect(page.getByText(/invite-only/)).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Create account" })).toHaveCount(0);
  });

  test("register without an invitation refuses a direct POST", async ({ page }) => {
    // Bypass the (absent) form: the action must not create an account.
    const response = await page.request.post("/auth/register", {
      form: {
        username: "uninvited",
        email: "uninvited@example.com",
        password: "password123",
        confirm_password: "password123",
      },
      maxRedirects: 0,
    });
    expect(response.headers()["set-cookie"] ?? "").not.toContain("__hf_session");
    await page.goto("/gardens");
    await expect(page).toHaveURL(/login/);
  });

  test("/register?token= redirects to the register form", async ({ page }) => {
    await page.goto("/register?token=abc");
    await expect(page).toHaveURL(/\/auth\/register\?token=abc$/);
    await expect(page).toHaveTitle(/Create account/);
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByLabel("First name")).toBeVisible();
    await expect(page.getByLabel("Last name")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("register requires username", async ({ page }) => {
    await page.goto("/auth/register?token=abc");
    await page.getByLabel("Email").fill("newuser@example.com");
    await page.getByLabel("Password", { exact: true }).fill("password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("input:invalid").first()).toBeVisible();
  });

  test("register with an invalid invitation shows the API error", async ({ page }) => {
    await page.goto("/auth/register?token=not-a-real-token");
    await page.getByLabel("Username").fill("badinvite");
    await page.getByLabel("Email").fill("badinvite@example.com");
    await page.getByLabel("Password", { exact: true }).fill("password123");
    await page.getByLabel("Confirm password").fill("password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Invalid or expired invitation")).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/register/);
  });

  test("register with a valid invitation ends signed in at /gardens", async ({ page }) => {
    const email = process.env.E2E_INVITE_EMAIL;
    const token = process.env.E2E_INVITE_TOKEN;
    test.skip(!email || !token, "E2E_INVITE_EMAIL / E2E_INVITE_TOKEN not set (seeded in CI)");

    await page.goto(`/register?token=${encodeURIComponent(token!)}`);
    await page.getByLabel("Username").fill("invitee");
    await page.getByLabel("Email").fill(email!);
    await page.getByLabel("Password", { exact: true }).fill("invitee-Pass-123!");
    await page.getByLabel("Confirm password").fill("invitee-Pass-123!");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/gardens");
    await expect(page).toHaveTitle(/My Gardens/);
    // The session is real: a reload stays signed in.
    await page.reload();
    await expect(page).toHaveURL(/gardens/);
  });

  test("register navigates to login page", async ({ page }) => {
    await page.goto("/auth/register");
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/login/);
  });

  test("unauthenticated access to /gardens redirects to login", async ({ page }) => {
    await page.goto("/gardens");
    await expect(page).toHaveURL(/login/);
  });

  test("successful login redirects to gardens", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL(/gardens/);
    await expect(page).toHaveTitle(/My Gardens/);
  });

  test("authenticated user visiting /auth/login is redirected to /gardens", async ({ page }) => {
    await login(page);
    await page.goto("/auth/login");
    await expect(page).toHaveURL(/gardens/);
  });

  test("logout clears session and redirects to login", async ({ page }) => {
    await login(page);
    await page.goto("/auth/logout");
    await expect(page).toHaveURL(/login/);
    // Confirm session is gone
    await page.goto("/gardens");
    await expect(page).toHaveURL(/login/);
  });
});
