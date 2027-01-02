import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";
import { ADMIN_EMAIL, FIXTURE_PASSWORD, skipWithoutFixtures } from "./helpers/fixtures";

const ADMIN_PAGES = [
  { path: "/admin", heading: "User Administration" },
  { path: "/admin/users", heading: "User Administration" },
  { path: "/admin/gardens", heading: "Garden Administration" },
  { path: "/admin/invitations", heading: "Invitations" },
];

test.describe("Admin access", () => {
  test("non-admins are redirected to /gardens and see no admin link", async ({ page }) => {
    await login(page);
    // Wait for the header, so that the missing link isn't just a page still loading.
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);

    for (const { path, heading } of ADMIN_PAGES) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/gardens$/);
      await expect(page.getByRole("heading", { name: heading, exact: true })).toHaveCount(0);
    }
  });

  test("admins can open every admin page", async ({ page }) => {
    skipWithoutFixtures();
    await login(page, ADMIN_EMAIL, FIXTURE_PASSWORD);
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Admin", exact: true })
    ).toBeVisible();

    for (const { path, heading } of ADMIN_PAGES) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, exact: true }), path).toBeVisible();
      await expect(page).toHaveURL(/\/admin\//);
    }
  });
});
