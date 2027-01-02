import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiClientError, createApiClient } from "./api-client.ts";

/** The message of the error thrown when the API answers 422 with this body. */
async function messageFor(t, body) {
  t.mock.method(globalThis, "fetch", async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status: 422,
      statusText: "Unprocessable Content",
    })
  );
  const err = await createApiClient("http://api.test").post("/x", {}).catch((e) => e);
  assert.ok(err instanceof ApiClientError);
  assert.equal(err.status, 422);
  return err.message;
}

test("names the field", async (t) => {
  const detail = [
    {
      type: "string_too_long",
      loc: ["body", "first_name"],
      msg: "String should have at most 100 characters",
    },
  ];
  assert.equal(
    await messageFor(t, { detail }),
    "First name: String should have at most 100 characters"
  );
});

test("joins several errors", async (t) => {
  const detail = [
    { loc: ["body", "name"], msg: "Field required" },
    { loc: ["body", "location"], msg: "Field required" },
  ];
  assert.equal(await messageFor(t, { detail }), "Name: Field required; Location: Field required");
});

test("drops Pydantic's prefix, and doesn't name the field twice", async (t) => {
  const detail = [
    { loc: ["body", "password"], msg: "Value error, must be at most 72 bytes" },
    { loc: ["body", "username"], msg: "Value error, Username must be 3–30 characters" },
  ];
  assert.equal(
    await messageFor(t, { detail }),
    "Password: must be at most 72 bytes; Username must be 3–30 characters"
  );
});

test("never includes the input", async (t) => {
  const detail = [{ loc: ["body", "password"], msg: "Too weak", input: "hunter2" }];
  assert.equal(await messageFor(t, { detail }), "Password: Too weak");
});

test("shows only the message if loc has no field name", async (t) => {
  const detail = [
    { loc: ["body"], msg: "Field required" },
    { loc: ["body", 12], msg: "JSON decode error" },
    { msg: "No loc" },
  ];
  assert.equal(await messageFor(t, { detail }), "Field required; JSON decode error; No loc");
});

test("keeps a string detail", async (t) => {
  assert.equal(await messageFor(t, { detail: "Invite expired" }), "Invite expired");
});

test("falls back to the status text, not raw JSON", async (t) => {
  for (const body of [{ detail: { code: 1 } }, { detail: [] }, { detail: [null, {}] }, "<html>"]) {
    assert.equal(await messageFor(t, body), "Unprocessable Content");
    t.mock.restoreAll();
  }
});
