import { test, expect, type Page } from "@playwright/test";
import { login, submitLogin } from "./helpers/auth";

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

  test("/reset-password?token= redirects to the reset form", async ({ page }) => {
    await page.goto("/reset-password?token=a%2Bb");
    await expect(page).toHaveURL(/\/auth\/reset-password\?token=a%2Bb$/);
    await expect(page.getByLabel("New password")).toBeVisible();
    await expect(page.locator('input[name="token"]')).toHaveValue("a+b");
  });

  test("/accept-invitation/:token redirects to the invite", async ({ page }) => {
    await login(page);
    await page.goto("/accept-invitation/abc%3Fd");
    await expect(page).toHaveURL(/\/invitations\/abc%3Fd$/);
    await expect(page.getByRole("button", { name: "Accept invitation" })).toBeVisible();
  });

  test("a logged-out user opening an invite link lands on it after login", async ({ page }) => {
    await page.goto("/accept-invitation/abc");
    await expect(page).toHaveURL(/\/auth\/login\?redirectTo=%2Finvitations%2Fabc$/);

    // A failed attempt must not lose the destination.
    await page.getByLabel("Email").fill("wrong@example.com");
    await page.getByLabel("Password").fill("wrongpassword");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid email or password")).toBeVisible();

    await submitLogin(page);
    await expect(page).toHaveURL(/\/invitations\/abc$/);
    await expect(page.getByRole("button", { name: "Accept invitation" })).toBeVisible();
  });

  test("a logged-out invitee can accept their invite after login", async ({ page }) => {
    const email = process.env.E2E_MEMBER_EMAIL;
    const password = process.env.E2E_MEMBER_PASSWORD;
    const token = process.env.E2E_GARDEN_INVITE_TOKEN;
    test.skip(!email || !password || !token, "E2E_MEMBER_* / E2E_GARDEN_INVITE_TOKEN not set (seeded in CI)");

    await page.goto(`/accept-invitation/${encodeURIComponent(token!)}`);
    // The API accepts the user's pending invites at login, so by the time they
    // click Accept they are already a member. That must not show an error.
    await submitLogin(page, email, password);
    await expect(page).toHaveURL(/\/invitations\//);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page).toHaveURL(/\/gardens$/);
    await expect(page.getByRole("link", { name: "CI Garden" })).toBeVisible();
  });

  test("login ignores a redirectTo that leaves the site or loops", async ({ page }) => {
    await login(page);
    for (const target of [
      "https://example.com/",
      "//example.com/",
      "/\\example.com/",
      "/\t/example.com/",
      "/.//example.com/",
      "/auth/logout",
      "/AUTH/logout",
      "/%61uth/logout",
      "/%E0%A4%A/logout",
    ]) {
      const response = await page.request.get(
        `/auth/login?redirectTo=${encodeURIComponent(target)}`,
        { maxRedirects: 0 }
      );
      expect(response.headers()["location"], target).toBe("/gardens");
    }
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

  test("the session cookie expires with the API token", async ({ page }) => {
    await login(page);
    const cookie = (await page.context().cookies()).find((c) => c.name === "__hf_session")!;
    const session = JSON.parse(
      Buffer.from(decodeURIComponent(cookie.value).split(".")[0], "base64").toString()
    );
    const { exp } = JSON.parse(
      Buffer.from(session.token.split(".")[1], "base64url").toString()
    );
    expect(Math.abs(cookie.expires - exp)).toBeLessThan(10);
  });

  test("submitting a form after the session expires returns to the form", async ({ page }) => {
    await login(page);
    await page.goto("/settings?from=test");
    // The browser drops the cookie when the token expires.
    await page.context().clearCookies({ name: "__hf_session" });
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/auth\/login\?redirectTo=%2Fsettings%3Ffrom%3Dtest$/);
    await submitLogin(page);
    await expect(page).toHaveURL(/\/settings\?from=test$/);
  });

  test("following a link after the session expires returns to the linked page", async ({ page }) => {
    await login(page);
    await page.context().clearCookies({ name: "__hf_session" });
    // A client-side navigation: the loaders see a request for /settings.data.
    await page.locator('a[href="/settings"]').first().click();
    await expect(page).toHaveURL(/\/auth\/login\?redirectTo=%2Fsettings$/);
    await submitLogin(page);
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("a form submitted without a same-site Referer goes to plain login", async ({ page }) => {
    await page.goto("/auth/login");
    const origin = new URL(page.url()).origin;
    for (const referer of [undefined, "https://example.com/settings"]) {
      const response = await page.request.post("/settings", {
        headers: { Origin: origin, ...(referer && { Referer: referer }) },
        maxRedirects: 0,
      });
      expect(response.headers()["location"], referer).toBe("/auth/login");
    }
  });

  test("a GET to /auth/logout asks first and keeps the session", async ({ page }) => {
    await login(page);
    const response = await page.goto("/auth/logout");
    expect(await response!.headerValue("set-cookie")).toBeNull();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.goto("/gardens");
    await expect(page).toHaveURL(/\/gardens$/);

    await page.goto("/auth/logout");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/login/);
    await page.goto("/gardens");
    await expect(page).toHaveURL(/login/);
  });

  test("a cross-site POST to /auth/logout is refused", async ({ page }) => {
    await login(page);
    const response = await page.request.post("/auth/logout", {
      headers: { Origin: "https://example.com" },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(400);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  });

  test("logout clears session and redirects to login", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/login/);
    // Confirm session is gone
    await page.goto("/gardens");
    await expect(page).toHaveURL(/login/);
  });
});
