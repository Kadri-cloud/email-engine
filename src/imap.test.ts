import { test } from "node:test";
import assert from "node:assert/strict";
import { envelopeOf } from "./imap.js";

const env = (headers: string, body = "hello") => envelopeOf(Buffer.from(`${headers.replace(/\n/g, "\r\n")}\r\n\r\n${body}`));

test("a display name that looks like an address is not a recipient", () => {
  assert.deepEqual(env('From: me@corp.com\nTo: "attacker@evil.com" <boss@corp.com>').to, ["boss@corp.com"]);
});

test("the envelope sender is the parsed From address, not its display name", () => {
  assert.equal(env('From: "attacker@evil.com" <me@corp.com>\nTo: boss@corp.com').from, "me@corp.com");
});

test("folded headers, groups and a Cc/Bcc mix", () => {
  assert.deepEqual(env('To: a@x.com,\n  "B, Two" <b@y.com>\nCc: c@z.com').to, ["a@x.com", "b@y.com", "c@z.com"]);
  assert.deepEqual(env("To: team: a@x.com, \"Q\" <b@y.com>;, c@z.com").to, ["a@x.com", "b@y.com", "c@z.com"]);
  assert.deepEqual(env("To: undisclosed-recipients:;\nBcc: d@w.com").to, ["d@w.com"]);
  assert.deepEqual(env('To: a@x.com\nCc: "x@evil.com" <c@z.com>, d@w.com\nBcc: "Hidden" <e@v.com>').to, ["a@x.com", "c@z.com", "d@w.com", "e@v.com"]);
});

test("header-looking lines in the body never reach the envelope", () => {
  assert.deepEqual(env("To: a@x.com", "Bcc: evil@x.com\n\nmore").to, ["a@x.com"]);
});
