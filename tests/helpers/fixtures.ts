import { test, type APIRequestContext } from "@playwright/test";

// Accounts and tokens created by seed_access_fixtures() in
// .github/scripts/seed_e2e.py, which uses the same names. Keep them in step.
export const FIXTURE_PASSWORD = process.env.E2E_FIXTURE_PASSWORD ?? "";
const TOKEN_PREFIX = process.env.E2E_FIXTURE_TOKEN ?? "";

export const ADMIN_EMAIL = "e2e-admin@example.com";
export const OWNER_EMAIL = "e2e-owner@example.com";

/** Owned by OWNER_EMAIL. The main test user is not a member. */
export const PRIVATE_GARDEN = {
  name: "E2E Private Garden",
  description: "Private description.",
  note: "Private garden note",
  plant: "Private Pumpkin",
};

export const USED_INVITE_TOKEN = `${TOKEN_PREFIX}-used`;
export const EXPIRED_RESET_TOKEN = `${TOKEN_PREFIX}-expired`;

/** A single-use account and its token. Each retry gets a fresh one. */
export function singleUse(purpose: "accept" | "reset" | "delete") {
  const key = `${purpose}-${test.info().retry}`;
  return { email: `e2e-${key}@example.com`, token: `${TOKEN_PREFIX}-${key}` };
}

export function skipWithoutFixtures() {
  test.skip(
    !FIXTURE_PASSWORD || !TOKEN_PREFIX,
    "E2E_FIXTURE_PASSWORD / E2E_FIXTURE_TOKEN not set (seeded in CI)"
  );
}

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8000/api/v1";

/** Signs a fixture account in to the API directly, without the UI. */
export async function apiAs(request: APIRequestContext, email: string) {
  const login = await request.post(`${API_BASE_URL}/auth/login`, {
    data: { email, password: FIXTURE_PASSWORD },
    failOnStatusCode: true,
  });
  const { access_token } = await login.json();
  const options = {
    headers: { Authorization: `Bearer ${access_token}` },
    failOnStatusCode: true,
  };
  return {
    get: async (path: string) => (await request.get(`${API_BASE_URL}${path}`, options)).json(),
    delete: (path: string) => request.delete(`${API_BASE_URL}${path}`, options),
  };
}
