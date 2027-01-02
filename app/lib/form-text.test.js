import assert from "node:assert/strict";
import { test } from "node:test";
import { getFormText } from "./form-text.ts";

test("converts CRLF to LF, so text at the limit stays within it", async () => {
  const note = "abcd\n".repeat(1000);
  // Parse a real form body: a browser submits the line breaks as CRLF.
  const body = new URLSearchParams({ note: note.replaceAll("\n", "\r\n") });
  const form = await new Response(body).formData();
  assert.equal(form.get("note").length, 6000);
  assert.equal(getFormText(form, "note"), note);
});

test("returns an empty string for a missing field", () => {
  assert.equal(getFormText(new FormData(), "note"), "");
});
