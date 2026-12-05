import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers/auth";

// Passes the API's zxcvbn check. A weak password gets a 422 before the API
// looks at the invitation, which would mask the error a spec is checking for.
const STRONG_PASSWORD = "invitee-Pass-123!";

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
    await expect(page.getByText("Invalid email or password")).toBeVisible();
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
        password: STRONG_PASSWORD,
        confirm_password: STRONG_PASSWORD,
      },
      maxRedirects: 0,
    });
    expect(response.headers()["set-cookie"] ?? "").not.toContain("__hf_session");

    // No cookie isn't enough: a tokenless register on the API creates a PENDING
    // account, which can't log in either. Logging in tells the two apart:
    // 401 "Invalid email or password" = no account, 403 "pending" = one was made.
    await page.goto("/auth/login");
    await page.getByLabel("Email").fill("uninvited@example.com");
    await page.getByLabel("Password").fill(STRONG_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid email or password")).toBeVisible();
    await expect(page.getByText(/pending approval/)).toHaveCount(0);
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
    await page.getByLabel("Password", { exact: true }).fill(STRONG_PASSWORD);
    await page.getByLabel("Confirm password").fill(STRONG_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Invalid or expired invitation")).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/register/);
  });

  test.describe("with the seeded invitation", () => {
    // The invitation is single-use: a retry after the valid-invite spec has
    // consumed it fails with "already used" and hides the real cause. Run once,
    // in order (the mismatch spec must go first). The config's
    // "retain-on-first-failure" trace mode still keeps a trace of the failure.
    test.describe.configure({ mode: "serial", retries: 0 });

    const email = process.env.E2E_INVITE_EMAIL;
    const token = process.env.E2E_INVITE_TOKEN;
    const password = STRONG_PASSWORD;

    test.beforeEach(() => {
      test.skip(!email || !token, "E2E_INVITE_EMAIL / E2E_INVITE_TOKEN not set (seeded in CI)");
    });

    async function fillRegisterForm(page: Page, username: string, address: string) {
      await page.goto(`/register?token=${encodeURIComponent(token!)}`);
      await page.getByLabel("Username").fill(username);
      await page.getByLabel("Email").fill(address);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByLabel("Confirm password").fill(password);
      await page.getByRole("button", { name: "Create account" }).click();
    }

    test("an invitation can't be used with a different email", async ({ page }) => {
      // A failed check doesn't consume the invitation, so the next spec can still use it.
      await fillRegisterForm(page, "notinvitee", "someone-else@example.com");
      // The API returns one generic error for every bad invitation (harvesting_api#191).
      // TODO: drop the old message once harvesting_api#191 is on develop.
      await expect(
        page.getByText(
          /Invalid or expired invitation|Invitation was issued for a different email address/
        )
      ).toBeVisible();
      await expect(page).toHaveURL(/\/auth\/register/);
    });

    test("a valid invitation ends signed in at /gardens", async ({ page }) => {
      await fillRegisterForm(page, "invitee", email!);
      await page.waitForURL("**/gardens");
      await expect(page).toHaveTitle(/My Gardens/);
      // The session is real: a reload stays signed in.
      await page.reload();
      await expect(page).toHaveURL(/gardens/);
    });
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
