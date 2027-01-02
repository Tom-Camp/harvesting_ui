import { defineConfig, devices } from "@playwright/test";
import { readFileSync } from "fs";

// Load .env.test if it exists
try {
  for (const line of readFileSync(".env.test", "utf8").split("\n")) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) process.env[match[1].trim()] ??= match[2].trim().replace(/^(['"])(.*)\1$/, "$2");
  }
} catch {
  // file is optional
}

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // Single-use fixtures are seeded once per attempt: raise ATTEMPTS in seed_e2e.py with this.
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "html",
  use: {
    baseURL: "http://localhost:5173",
    // Keep a trace of a test's first failing attempt; specs run with retries: 0
    // (the single-use invite specs in auth.spec.ts) still get one.
    trace: "retain-on-first-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
