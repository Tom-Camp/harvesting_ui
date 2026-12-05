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

  test("document responses send security headers", async ({ page }) => {
    const response = await page.request.get("/auth/login");
    const headers = response.headers();

    const csp = headers["content-security-policy"];
    expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(headers["strict-transport-security"]).toMatch(/max-age=\d+/);
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toBeTruthy();
  });

  test("pages load without CSP violations", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
    });

    await page.goto("/auth/login");
    await login(page);
    await page.waitForLoadState("networkidle");

    expect(violations).toEqual([]);
  });
});
