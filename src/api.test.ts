// The action API's authorization rules, driven in-process with app.request():
// no network, no mail server. A fake runner stands in for the one account.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import addressparser from "nodemailer/lib/addressparser/index.js";
import { createApi } from "./api.js";
import { envelopeOf } from "./imap.js";
import { Recipient } from "./schema.js";
import { openStore } from "./store.js";
import { Engine } from "./sync.js";

const dir = mkdtempSync(join(tmpdir(), "ee-api-test-"));
const store = openStore(join(dir, "engine.db"), "test-secret");
const engine = new Engine(store, { dataDir: dir });
const app = createApi(engine, "ADMIN");
after(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const acc = store.upsertAccount({ provider: "inbound", address: "me@example.com", inbound: { host: "127.0.0.1", port: 1, accept_any_recipient: false } });
const inbox = store.upsertFolder(acc, "INBOX", "Inbox", "inbox");
const archive = store.upsertFolder(acc, "Archive", "Archive", "archive");
const msg = (id: string) =>
  store.insertMessage({ id, account: acc, thread_id: `thr_${id}`, header_message_id: `<${id}@x>`, in_reply_to: null, refs: [], subject: id, from: { address: "z@example.com" }, to: [], cc: [], date: new Date().toISOString(), flags: { seen: false, flagged: false, answered: false, draft: false }, trust: "unverified", size: 1, snippet: "", has_attachments: false, fingerprint: id } as any);
msg("msg_in");
store.linkFolder("msg_in", inbox.id, "1");
msg("msg_arc");
store.linkFolder("msg_arc", archive.id, "2");

// Tag actions run entirely in the store; send goes through this adapter, whose Sent append fails.
const sent: Buffer[] = [];
(engine as any).runners.set(acc, {
  config: { address: "me@example.com" },
  adapter: { capabilities: { sent_copy: "client" }, send: async (raw: Buffer) => void sent.push(raw), append: async () => { throw new Error("disk full"); } },
  folderByRole: (role: string) => (role === "sent" ? { id: "f_sent", path: "Sent" } : undefined),
  syncPaths: async () => {},
  stop: async () => {},
});

async function call(tok: string, method: string, path: string, body?: unknown) {
  const r = await app.request(path, { method, headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: r.status, body: (await r.json().catch(() => null)) as any };
}
let n = 0;
const act = (tok: string, type: string, params: unknown, propose = false, client_key = `k${++n}`) =>
  call(tok, "POST", `/actions${propose ? "?mode=propose" : ""}`, { client_key, type, params });
const tag = (tok: string, propose = false, message_id = "msg_in") => act(tok, "tag", { message_id, add: [`t${n}`] }, propose);
const token = async (spec: object) => (await call("ADMIN", "POST", "/tokens", spec)).body.secret as string;

const dflt = await token({ name: "dflt", accounts: [acc] });
const po = await token({ name: "po", accounts: [acc], mode: "propose_only", actions: ["approve", "tag", "undo"] });
const d1 = await token({ name: "d1", accounts: [acc], mode: "direct", actions: ["approve", "tag", "set_flags", "move", "send", "delete"] });
const d2 = await token({ name: "d2", accounts: [acc], mode: "direct" });
const inboxOnly = await token({ name: "inbox-only", accounts: [acc], folders: ["inbox"], mode: "direct" });

test("a token with no actions listed cannot approve", async () => {
  const p = await tag("ADMIN", true);
  assert.equal((await call(dflt, "POST", `/actions/${p.body.id}/approve`)).status, 403);
});

test("a propose_only token that lists approve cannot approve", async () => {
  const p = await tag("ADMIN", true);
  assert.equal((await call(po, "POST", `/actions/${p.body.id}/approve`)).status, 403);
});

test("a direct token cannot approve its own proposal, but may approve another's", async () => {
  const own = await tag(d1, true);
  assert.equal(own.body.status, "proposed");
  assert.equal((await call(d1, "POST", `/actions/${own.body.id}/approve`)).status, 403);
  const other = await tag(d2, true);
  const r = await call(d1, "POST", `/actions/${other.body.id}/approve`);
  assert.notEqual(r.status, 403);
  assert.equal(r.body.status, "executed");
});

test("the admin may approve its own proposal", async () => {
  const p = await tag("ADMIN", true);
  assert.equal((await call("ADMIN", "POST", `/actions/${p.body.id}/approve`)).body.status, "executed");
});

test("a propose_only token cannot undo", async () => {
  const a = await tag("ADMIN");
  assert.equal(a.body.status, "executed");
  assert.equal((await call(po, "POST", `/actions/${a.body.id}/undo`)).status, 403);
  assert.equal((await call(d1, "POST", `/actions/${a.body.id}/undo`)).status, 403, "d1 does not list undo");
  assert.equal((await call(d2, "POST", `/actions/${a.body.id}/undo`)).body.status, "reverted");
});

test("a direct token's send and delete are proposed; its set_flags and move are not; the admin's delete is not", async () => {
  const before = sent.length;
  assert.equal((await act(d1, "send", { account: acc, to: [{ address: "bob@example.com" }], subject: "s", text: "t" })).body.status, "proposed");
  assert.equal(sent.length, before, "nothing was sent");
  assert.equal((await act(d1, "delete", { message_id: "msg_in" })).body.status, "proposed");
  assert.notEqual((await act(d1, "set_flags", { message_id: "msg_in", set: { seen: true } })).body.status, "proposed");
  assert.notEqual((await act(d1, "move", { message_id: "msg_in", to_folder_id: archive.id })).body.status, "proposed");
  assert.notEqual((await act("ADMIN", "delete", { message_id: "msg_in" })).body.status, "proposed");
});

test("token names are unique and never admin", async () => {
  assert.equal((await call("ADMIN", "POST", "/tokens", { name: "d1" })).status, 409);
  assert.equal((await call("ADMIN", "POST", "/tokens", { name: "Admin" })).status, 400);
  assert.equal((await call("ADMIN", "GET", "/tokens")).body.filter((t: any) => t.name === "d1").length, 1);
});

test("a client_key replay by another token is 403 and reveals nothing; by the same token returns the action", async () => {
  const a = await act(d1, "tag", { message_id: "msg_in", add: ["replay"] }, false, "shared-key");
  const other = await act(d2, "tag", { message_id: "msg_in", add: [] }, false, "shared-key");
  assert.equal(other.status, 403);
  assert.ok(!JSON.stringify(other.body).includes(a.body.id), "action id leaked");
  const same = await act(d1, "tag", { message_id: "msg_in", add: [] }, false, "shared-key");
  assert.equal(same.body.id, a.body.id);
});

test("a folder-scoped token gets not found for a message outside its folders", async () => {
  assert.equal((await tag(inboxOnly, false, "msg_arc")).status, 404);
  assert.equal((await tag(inboxOnly, false, "msg_nope")).status, 404);
  assert.equal((await act(inboxOnly, "create_draft", { account: acc, to: [{ address: "b@example.com" }], subject: "s", text: "t", in_reply_to: "msg_arc" })).status, 404);
  assert.equal((await tag(inboxOnly, false, "msg_in")).body.status, "executed");
});

test("a recipient rejects header injection in the name and anything but one addr-spec in the address", () => {
  assert.ok(Recipient.safeParse({ address: "bob@example.com", name: "Bob Smith" }).success);
  assert.ok(!Recipient.safeParse({ address: "bob@example.com", name: "Bob\r\nBcc: evil@example.com" }).success);
  assert.ok(!Recipient.safeParse({ address: "bob@example.com", name: "Bob\nX" }).success);
  for (const address of ["bob", "a@b@example.com", "bob @example.com", "a@x.com, b@y.com", "<a@x.com>", 'a"@x.com', "a@x.com;", "a@x.com\r\n"]) {
    assert.ok(!Recipient.safeParse({ address }).success, address);
  }
});

test("compose passes names as structured addresses: quotes survive, display names never become recipients", async () => {
  const before = sent.length;
  const to = [{ name: "attacker@evil.com", address: "boss@corp.com" }, { name: 'Eve "the boss"', address: "eve@corp.com" }];
  const r = await act("ADMIN", "send", { account: acc, to, subject: "s", text: "t" });
  assert.equal(sent.length, before + 1, JSON.stringify(r.body));
  const raw = sent.at(-1)!;
  assert.deepEqual(envelopeOf(raw).to, ["boss@corp.com", "eve@corp.com"]);
  const toHeader = /^To: (.*)$/m.exec(raw.toString())![1]!;
  assert.deepEqual(addressparser(toHeader, { flatten: true }).map((a) => a.name), ["attacker@evil.com", 'Eve "the boss"']);
});

test("a failed Sent copy after a successful send leaves the action executed, with a note", async () => {
  const before = sent.length;
  const r = await act("ADMIN", "send", { account: acc, to: [{ address: "bob@example.com" }], subject: "s", text: "t" });
  assert.equal(sent.length, before + 1);
  assert.equal(r.body.status, "executed", JSON.stringify(r.body));
  assert.match(r.body.result.sent_copy, /^failed: disk full/);
});

test("the MCP server refuses to start on the admin ENGINE_TOKEN alone", () => {
  const env: NodeJS.ProcessEnv = { ...process.env, ENGINE_TOKEN: "admin-secret", ENGINE_URL: "http://127.0.0.1:9" };
  delete env.ENGINE_MCP_TOKEN;
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./mcp.js", import.meta.url))], { env, input: "", timeout: 10000, encoding: "utf8" });
  assert.equal(r.status, 1, `exit ${r.status} ${r.signal ?? ""}`);
  assert.match(r.stderr, /ENGINE_MCP_TOKEN/);
});
