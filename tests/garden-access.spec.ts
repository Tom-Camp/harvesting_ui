import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers/auth";
import {
  apiAs,
  FIXTURE_PASSWORD,
  OWNER_EMAIL,
  PRIVATE_GARDEN,
  skipWithoutFixtures,
} from "./helpers/fixtures";

const SECRETS = Object.values(PRIVATE_GARDEN);

test.describe("Garden access", () => {
  let gardenPath: string;
  let plantPath: string;

  test.beforeEach(async ({ playwright }) => {
    skipWithoutFixtures();
    const request = await playwright.request.newContext();
    const api = await apiAs(request, OWNER_EMAIL);
    const gardens: { name: string; slug: string }[] = await api.get("/gardens");
    const { slug } = gardens.find((g) => g.name === PRIVATE_GARDEN.name)!;
    const plants: { id: string; species: string }[] = await api.get(`/gardens/${slug}/plants`);
    const plant = plants.find((p) => p.species === PRIVATE_GARDEN.plant)!;
    gardenPath = `/gardens/${slug}`;
    plantPath = `${gardenPath}/plants/${plant.id}`;
    await request.dispose();
  });

  /** The server's HTML and route data, read before any client code can hide anything. */
  async function responses(page: Page, path: string) {
    const html = await (await page.request.get(path)).text();
    const data = await (await page.request.get(`${path}.data`)).text();
    return { html, data };
  }

  test("the owner sees their garden and plant", async ({ page }) => {
    // Proves that the strings the next spec looks for do appear for someone with access.
    await login(page, OWNER_EMAIL, FIXTURE_PASSWORD);
    const { html, data } = await responses(page, gardenPath);
    expect(html).toContain(PRIVATE_GARDEN.name);
    for (const secret of SECRETS) expect(data).toContain(secret);
    expect((await responses(page, plantPath)).data).toContain(PRIVATE_GARDEN.plant);
  });

  test("a non-member gets an error page without the garden's data", async ({ page }) => {
    await login(page);
    for (const path of [gardenPath, plantPath]) {
      await page.goto(path);
      await expect(page.getByText("Failed to load garden."), path).toBeVisible();

      const { html, data } = await responses(page, path);
      for (const secret of SECRETS) {
        expect(html, path).not.toContain(secret);
        expect(data, path).not.toContain(secret);
      }
    }
  });
});

test("an unknown garden shows a not-found page", async ({ page }) => {
  await login(page);
  const response = await page.goto("/gardens/no-such-garden");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Garden not found.")).toBeVisible();
});
