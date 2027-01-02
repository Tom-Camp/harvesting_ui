// Runs server.js against the production build: `npm run build && npm run test:server`.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readdirSync } from "node:fs";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { after, before, test } from "node:test";
import { URLSearchParams } from "node:url";

const TOKEN = "s3cret-Token_value";

const API_ERROR = "Stub API failure";

const RATE_LIMITED = "Too many requests. Please try again later.";

const apiCalls = [];
let rateLimited = false;

// Accepts any sign-in and fails everything else, or rate-limits every call.
const api = http.createServer((req, res) => {
  req.resume();
  apiCalls.push({ path: req.url, forwardedFor: req.headers["x-forwarded-for"] });
  if (rateLimited) {
    res.writeHead(429, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ detail: RATE_LIMITED }));
  }
  const ok = req.url.endsWith("/auth/login");
  res.writeHead(ok ? 200 : 500, { "Content-Type": "application/json" });
  res.end(JSON.stringify(ok ? { access_token: "stub-token" } : { detail: API_ERROR }));
});

let server;
let port;
let output = "";

// http.request sends the path as written; fetch would normalise it first.
function request(path, { method = "GET", headers = {}, body, host = "127.0.0.1" } = {}) {
  return new Promise((resolve, reject) => {
    http
      .request({ host, port, path, method, headers }, (res) => {
        res.body = "";
        res.setEncoding("utf8").on("data", (chunk) => (res.body += chunk));
        res.on("end", () => resolve(res));
      })
      .on("error", reject)
      .end(body);
  });
}

async function waitFor(check, what) {
  for (let i = 0; i < 200; i++) {
    const result = check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`Timed out waiting for ${what}. Server output:\n${output}`);
}

/** Requests `path` and returns the response and everything the server logged for it. */
async function logFor(path, options) {
  const start = output.length;
  const res = await request(path, options);
  await waitFor(() => / ms\n/.test(output.slice(start)), `the log line for ${path}`);
  return { res, log: output.slice(start) };
}

before(async () => {
  await once(api.listen(0, "127.0.0.1"), "listening");
  server = spawn(process.execPath, ["server.js"], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      // Unset, as it may be on the server: server.js has to default it to production.
      NODE_ENV: undefined,
      // All interfaces, to also test connections that don't come from loopback.
      HOST: "0.0.0.0",
      PORT: "0",
      SESSION_SECRET: "test-only-not-a-secret-but-32-chars-long",
      API_BASE_URL: `http://127.0.0.1:${api.address().port}/api/v1`,
    },
  });
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding("utf8").on("data", (chunk) => (output += chunk));
  }
  port = await waitFor(() => output.match(/localhost:(\d+)/)?.[1], "the server to start");
});

after(() => {
  server?.kill("SIGKILL");
  api.closeAllConnections();
  api.close();
});

const redirectTo = encodeURIComponent(`/invitations/${TOKEN}`);

for (const [path, logged] of [
  [`/auth/reset-password?token=${TOKEN}`, "/auth/reset-password"],
  [`/auth/reset-password.data?token=${TOKEN}`, "/auth/reset-password.data"],
  [`/reset-password?token=${TOKEN}`, "/reset-password"],
  [`/reset-password.data?token=${TOKEN}`, "/reset-password.data"],
  [`/auth/register?token=${TOKEN}`, "/auth/register"],
  [`/auth/register.data?token=${TOKEN}`, "/auth/register.data"],
  [`/register?token=${TOKEN}`, "/register"],
  [`/register.data?token=${TOKEN}`, "/register.data"],
  [`/auth/login?redirectTo=${redirectTo}`, "/auth/login"],
  [`/auth/login.data?redirectTo=${redirectTo}`, "/auth/login.data"],
  [`/auth/logout?redirectTo=${redirectTo}`, "/auth/logout"],
  [`/auth/logout.data?redirectTo=${redirectTo}`, "/auth/logout.data"],
  [`/invitations/${TOKEN}`, "/invitations/[redacted]"],
  [`/invitations/${TOKEN}.data`, "/invitations/[redacted].data"],
  [`/invitations/${TOKEN}/_.data`, "/invitations/[redacted].data"],
  [`/accept-invitation/${TOKEN}`, "/accept-invitation/[redacted]"],
  [`/accept-invitation/${TOKEN}.data`, "/accept-invitation/[redacted].data"],
  // Other spellings the router also matches
  [`/Invitations/${TOKEN}`, "/Invitations/[redacted]"],
  [`/%69nvitations/${TOKEN}`, "/%69nvitations/[redacted]"],
  [`/x/../invitations/${TOKEN}`, "/invitations/[redacted]"],
]) {
  test(`keeps the token out of the log: ${path}`, async () => {
    const { log } = await logFor(path);
    assert.ok(!log.includes(TOKEN), log);
    assert.ok(log.includes(`GET ${logged} `), log);
  });
}

// Requests the app rejects: the error must not repeat the URL in the log.
for (const [method, path, status, logged] of [
  ["GET", `//invitations/${TOKEN}`, 404, "//invitations/[redacted]"],
  ["GET", `/invitations/${TOKEN}/extra`, 404, "/invitations/[redacted]"],
  ["GET", `/invitations/${TOKEN}/extra.data`, 404, "/invitations/[redacted].data"],
  ["GET", `/invitations%2F${TOKEN}`, 404, "/invitations/[redacted]"],
  ["GET", `/invitations%252F${TOKEN}`, 404, "/invitations/[redacted]"],
  ["GET", `/invitations%20/${TOKEN}`, 404, "/invitations%20/[redacted]"],
  ["GET", `/gardens/invitations/${TOKEN}`, 404, "/gardens/invitations/[redacted]"],
  ["POST", `/accept-invitation/${TOKEN}`, 405, "/accept-invitation/[redacted]"],
  ["POST", `/accept-invitation/${TOKEN}.data`, 405, "/accept-invitation/[redacted].data"],
  ["PROPFIND", `/invitations/${TOKEN}`, 405, "/invitations/[redacted]"],
  ["GET", `/invitations/${TOKEN}%zz`, 400, "/invitations/[redacted]"],
  ["GET", `http://example.com/invitations/${TOKEN}`, 400, "/invitations/[redacted]"],
]) {
  test(`keeps the token out of the log: ${method} ${path} (${status})`, async () => {
    const { res, log } = await logFor(path, { method });
    assert.equal(res.statusCode, status, log);
    assert.ok(!log.includes(TOKEN), log);
    assert.ok(log.includes(`${method} ${logged} ${status} `), log);
  });
}

test("signs in, and still logs real errors", async () => {
  const { res: login } = await logFor("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "email=a%40example.com&password=not-a-real-password",
  });
  assert.equal(login.statusCode, 302);
  assert.equal(login.headers.location, "/gardens");
  const [cookie] = login.headers["set-cookie"];
  assert.match(cookie, /^__hf_session=.*HttpOnly; Secure/);

  // The API fails every other request, so the page's loaders throw.
  const { res: page } = await logFor("/gardens", { headers: { Cookie: cookie.split(";")[0] } });
  assert.equal(page.statusCode, 500);
  await waitFor(() => output.includes(API_ERROR), "the API error");
});

const AUTH_FORMS = [
  ["login", { email: "a@example.com", password: "x" }],
  [
    "register",
    {
      email: "a@example.com",
      username: "a",
      password: "x",
      confirm_password: "x",
      invitation_token: TOKEN,
    },
  ],
  ["forgot-password", { email: "a@example.com" }],
  ["reset-password", { token: TOKEN, new_password: "x", confirm_password: "x" }],
];

/** Submits an auth form and returns the page and the API calls it made. */
async function submit(name, fields, headers = {}, host) {
  apiCalls.length = 0;
  const { res } = await logFor(`/auth/${name}?token=${TOKEN}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(fields).toString(),
    host,
  });
  return { res, calls: [...apiCalls] };
}

for (const [name, fields] of AUTH_FORMS) {
  // The tests connect from loopback, as the reverse proxy does.
  for (const [what, header, expected] of [
    ["the visitor's IP", "203.0.113.7", "203.0.113.7"],
    ["the visitor's IPv6 address", "2001:db8::7", "2001:db8::7"],
    ["only the proxy's entry, not the browser's", "198.51.100.9, 203.0.113.7", "203.0.113.7"],
    ["the connecting IP if the header is not an address", "not-an-ip", "127.0.0.1"],
    ["the connecting IP if there is no header", undefined, "127.0.0.1"],
  ]) {
    test(`${name} sends the API ${what}`, async () => {
      const { calls } = await submit(name, fields, header && { "X-Forwarded-For": header });
      assert.deepEqual(calls, [{ path: `/api/v1/auth/${name}`, forwardedFor: expected }]);
    });
  }

  test(`${name} shows the API's rate limit message`, async () => {
    rateLimited = true;
    try {
      const { res } = await submit(name, fields);
      assert.equal(res.statusCode, 200);
      assert.ok(res.body.includes(RATE_LIMITED), res.body);
    } finally {
      rateLimited = false;
    }
  });
}

test("ignores X-Forwarded-For on connections that don't come from the proxy", async (t) => {
  const host = Object.values(networkInterfaces())
    .flat()
    .find((ip) => ip?.family === "IPv4" && !ip.internal)?.address;
  if (!host) return t.skip("no non-loopback address on this machine");
  const { calls } = await submit("login", AUTH_FORMS[0][1], { "X-Forwarded-For": "203.0.113.7" }, host);
  assert.deepEqual(calls, [{ path: "/api/v1/auth/login", forwardedFor: host }]);
});

test("logs other paths in full, without the query string", async () => {
  for (const path of ["/admin/invitations", "/admin/invitations.data", "/gardens/my-plot"]) {
    const { log } = await logFor(`${path}?q=private`);
    assert.match(log, new RegExp(`^GET ${path.replaceAll(".", "\\.")} \\d{3} \\S+ - [\\d.]+ ms$`, "m"));
    assert.ok(!log.includes("private"), log);
  }
});

test("serves pages compressed, with a CSP and no x-powered-by", async () => {
  const res = await request("/auth/login", { headers: { "Accept-Encoding": "gzip" } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["content-encoding"], "gzip");
  assert.match(res.headers["content-security-policy"], /nonce-/);
  assert.equal(res.headers["x-powered-by"], undefined);
});

test("serves hashed assets as immutable", async () => {
  const [asset] = readdirSync(new URL("build/client/assets", import.meta.url));
  const res = await request(`/assets/${asset}`);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["cache-control"], "public, max-age=31536000, immutable");
});

// Last: it stops the server, and checks the complete output.
test("shuts down cleanly on SIGTERM, having logged no token", async () => {
  server.kill("SIGTERM");
  const [code, signal] = await once(server, "close");
  assert.deepEqual([code, signal], [0, null]);
  assert.ok(!output.includes(TOKEN), output);
});
