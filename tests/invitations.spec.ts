import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";
import {
  FIXTURE_PASSWORD,
  PRIVATE_GARDEN,
  singleUse,
  skipWithoutFixtures,
  USED_INVITE_TOKEN,
} from "./helpers/fixtures";

test.describe("Garden invitations", () => {
  test("accepting an invitation adds the garden", async ({ page }) => {
    skipWithoutFixtures();
    const { email, token } = singleUse("accept");
    const garden = page.getByRole("link", { name: PRIVATE_GARDEN.name });

    await login(page, email, FIXTURE_PASSWORD);
    await expect(page).toHaveTitle(/My Gardens/);
    // Not a member yet: it is the click that adds the garden, not the login.
    await expect(garden).toHaveCount(0);

    await page.goto(`/invitations/${token}`);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page).toHaveURL(/\/gardens$/);
    await expect(garden).toBeVisible();
  });

  test("an invalid invitation shows an error", async ({ page }) => {
    await login(page);
    await page.goto("/invitations/not-a-real-token");
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.getByText("Invitation not found")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Garden invitation" })).toBeVisible();
  });

  test("an already-used invitation shows an error", async ({ page }) => {
    skipWithoutFixtures();
    await login(page);
    await page.goto(`/invitations/${USED_INVITE_TOKEN}`);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.getByText("Invitation already accepted")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Garden invitation" })).toBeVisible();
  });
});
