import type { Page } from "@playwright/test";

export const TEST_EMAIL = process.env.TEST_EMAIL ?? "test@example.com";
export const TEST_PASSWORD = process.env.TEST_PASSWORD ?? "testpassword";

export async function login(page: Page, email = TEST_EMAIL, password = TEST_PASSWORD) {
  await page.goto("/auth/login");
  await submitLogin(page, email, password);
  await page.waitForURL("**/gardens");
}

/** Fills in and submits the login form on the current page. */
export async function submitLogin(page: Page, email = TEST_EMAIL, password = TEST_PASSWORD) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
