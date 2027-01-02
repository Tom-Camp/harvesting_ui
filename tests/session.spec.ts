import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";
import {
  ADMIN_EMAIL,
  apiAs,
  FIXTURE_PASSWORD,
  singleUse,
  skipWithoutFixtures,
} from "./helpers/fixtures";

test("a 401 from the API clears the session", async ({ page, context, playwright }) => {
  skipWithoutFixtures();
  const { email } = singleUse("delete");
  const hasSession = async () =>
    (await context.cookies()).some((cookie) => cookie.name === "__hf_session");

  await login(page, email, FIXTURE_PASSWORD);
  expect(await hasSession()).toBe(true);

  // Deleting the user makes the API answer 401 to their still unexpired token.
  const request = await playwright.request.newContext();
  const api = await apiAs(request, ADMIN_EMAIL);
  const users: { id: string; email: string }[] = await api.get("/users");
  await api.delete(`/users/${users.find((u) => u.email === email)!.id}`);
  await request.dispose();

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/auth\/login/);
  expect(await hasSession()).toBe(false);

  await page.goto("/gardens");
  await expect(page).toHaveURL(/\/auth\/login/);
});
