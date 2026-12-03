import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";

// A JWT's base64url-encoded header always starts with `eyJ` (`{"`).
const JWT_PATTERN = /eyJ[\w-]+\.[\w-]+\.[\w-]*/;

test.describe("Security", () => {
  test("session JWT is not exposed in page HTML or route data", async ({ page }) => {
    await login(page);

    const html = await (await page.request.get("/gardens")).text();
    expect(html).not.toMatch(JWT_PATTERN);

    // Client-side navigation fetches loader data from `.data` endpoints.
    const data = await (await page.request.get("/gardens.data")).text();
    expect(data).not.toMatch(JWT_PATTERN);
  });
});
