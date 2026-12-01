# Reference

[Back to the README](../README.md)

## HTTP API

All routes except `/health` need `Authorization: Bearer <token>`: either the admin token from `ENGINE_TOKEN`, or a scoped token created with `POST /tokens`.

| Route | Purpose |
| --- | --- |
| `GET /health` | Cursor and account status |
| `GET /events?after=N&limit=500` | The log from a cursor, filtered to the token's scope |
| `GET /stream?after=N` | Server-Sent Events: replay from a cursor, then live |
| `POST /events` | Publish a derived event (tokens with `publish: true`) |
| `GET /search?q=&tag=` | Full-text search over the local index, a tag filter, or both |
| `GET /tags` | Engine-owned tags in use, with counts |
| `GET /messages/:id` | Message metadata and folder links |
| `GET /messages/:id/body` | Parsed body, fetched from the server on demand |
| `GET /messages/:id/attachments`, `/attachments/:index` | List attachments, or download one |
| `GET /threads/:id` | Messages in a thread, in order |
| `GET /accounts`, `POST /accounts` | List or connect mailboxes |
| `GET /accounts/:id/folders` | Folders with their roles |
| `GET /tokens`, `POST /tokens`, `DELETE /tokens/:id` | Scoped tokens (admin only). The secret is returned once |
| `POST /actions` | Execute an action. Add `?mode=propose` to queue it instead |
| `GET /actions/:id` | Action status, journal and result |
| `POST /actions/:id/approve`, `/reject`, `/undo` | Move an action through its lifecycle |

## Events

`message.received`, `message.updated`, `message.deleted`, `thread.updated`, `action.updated`, `account.status`, `timer.fired`. Every event carries `cursor`, `type`, `account`, `occurred_at`, `observed_at` and a typed `payload`. Schemas live in `src/schema.ts`, and as JSON Schema in [spec/](../spec).

## Actions

`set_folders`, `move`, `set_flags`, `tag`, `delete`, `create_draft`, `send`, `schedule_timer`, plus the controls `propose`, `approve`, `reject`, `undo`. Every mutating call carries a `client_key`; repeating a key returns the original action and does nothing.

An action moves through these states, and every step is an `action.updated` event:

```mermaid
stateDiagram-v2
    [*] --> proposed: queued for approval
    [*] --> approved: runs at once
    proposed --> approved: approve
    proposed --> rejected: reject
    approved --> executing
    executing --> executed
    executing --> failed
    executed --> reverted: undo
```

An action is queued when any of these is true: the request says `?mode=propose`, the token is `propose_only`, or the action is `send` or `delete` and the caller is not the admin. Everything else runs at once.

An action that names a message the token cannot see, or one that does not exist, is answered with 404.

`set_folders` takes the complete set of folder ids a message should be in. Label providers apply it in one call; on IMAP and Graph a second folder becomes a second copy, which the engine recognises as the same message with two links. `tag` adds or removes engine-owned tags; names are lowercase with dots, dashes or colons, and every change is one `message.updated` carrying `changes.tags`.

```bash
curl -X POST "http://127.0.0.1:8080/actions?mode=propose" \
  -H "authorization: Bearer test" -H "content-type: application/json" \
  -d '{"client_key":"my-key-1","type":"move","params":{"message_id":"msg_...","to_folder_id":"fld_..."}}'
```

## Scoped tokens

A token is the permission one agent holds. Empty lists mean "all", with one exception: `approve` is never implied and must be named.

```bash
curl -X POST http://127.0.0.1:8080/tokens -H "authorization: Bearer test" -H "content-type: application/json" -d '{
  "name": "newsletter-triage",
  "accounts": ["acc_..."], "folders": ["inbox"],
  "events": ["message.received", "message.updated", "action.updated"],
  "actions": ["search", "get_message", "get_action", "move", "set_flags", "propose"],
  "redact": ["otp", "card"], "mode": "propose_only"
}'
```

With `mode: "propose_only"` every write the agent makes lands in the queue as a proposal. The rules that keep the queue honest:

- **Who may approve.** The admin, or a token that names `approve`, is not `propose_only`, and did not make the proposal itself.
- **Send and delete always queue** for every token except the admin's, whatever the token's mode.
- **Undo is a write.** A `propose_only` token cannot undo.
- **Folder limits apply to writes.** A token restricted to folder roles can only act on messages it can read.
- **Names are identities.** Token names are unique, `admin` is reserved, and a `client_key` can only be repeated by the token that first used it.

Redaction classes: `otp`, `card`, `iban`, `email`, `phone`, or `re:<pattern>`. Redaction applies to message bodies and snippets; subjects, addresses and attachments are not masked. Every read response carries `as_of`, the account's last successful sync, so an agent knows how stale its view is.

## MCP server

The MCP server (`src/mcp.ts`, run with `npx -y email-engine-mcp`, or `node dist/mcp.js` from a clone) is a thin consumer of the HTTP API that holds one scoped token. Whatever that token may see and do is exactly what the agent may see and do. It reads `ENGINE_URL` and `ENGINE_MCP_TOKEN` from its environment and talks to the client over stdio. It refuses to start without `ENGINE_MCP_TOKEN` and never uses the admin token.

Tools: `search_mail` (text, tag or both), `get_message`, `get_thread`, `get_attachment`, `list_accounts_and_folders`, `list_events`, `list_tags`, `set_folders`, `move_message`, `set_flags`, `tag_message`, `delete_message`, `create_draft`, `send_mail`, `schedule_timer`, `get_action`, `approve_action`, `reject_action`, `undo_action`. With a `propose_only` token every write comes back as a proposal for a human to approve. `node test/mcp-smoke.mjs` drives the server as a client and checks all of this.

Every tool carries MCP annotations so a client can decide what to confirm. Read-only: `search_mail`, `get_message`, `get_attachment`, `get_thread`, `list_accounts_and_folders`, `list_events`, `list_tags`, `get_action`. Destructive: `delete_message`, `send_mail`, `approve_action`. The rest are reversible writes. Tools that return text written by outside senders are marked open-world.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `ENGINE_TOKEN` | generated and printed | Admin bearer token |
| `ENGINE_PORT` | `8080` | HTTP port |
| `ENGINE_DATA` | `./data` | Directory for the SQLite file |
| `ENGINE_SECRET` | generated, kept as `engine.secret` beside the database | Key material for encrypting stored credentials |
| `ENGINE_WEBHOOK` | unset | POST every event to this URL |
| `ENGINE_DEBUG` | unset | Log idle wake-ups and poll decisions |

## Attachments

`GET /messages/:id/attachments` lists them with index, filename, type and size. `GET /messages/:id/attachments/:index` returns the bytes with the right content type and filename. The MCP tool `get_attachment` returns text-like files as text and others as a base64 blob, up to 5 MB. Nothing is cached yet: each download fetches and parses the message source.

## What the engine does, in detail

- **Syncs** any IMAP account with IDLE push, QRESYNC/CONDSTORE incremental sync (expunges arrive as VANISHED, no per-poll UID scans), reconnect with backoff, folder-role detection, and a password or an OAuth refresh token for login (XOAUTH2 and OAUTHBEARER, so Gmail and Microsoft 365 work over plain IMAP).
- **Syncs** any JMAP account (Fastmail, Stalwart) with state-based delta sync, EventSource push, native threads and server-side filing of sent mail. Both adapters implement one interface; nothing above them knows which protocol is underneath.
- **Receives forwarded mail** on its own SMTP port for accounts where IMAP is switched off but forwarding is allowed. Read-only by nature, and it never trusts authentication headers handed to it over plain SMTP.
- **Speaks the Gmail API and Microsoft Graph** natively: labels as folders with a virtual Archive, `history.list` sync with Gmail; per-folder delta queries with immutable ids on Graph. Both poll until push (Pub/Sub, change notifications) is configured. Both are proven against mock servers in the conformance suite; live use needs your own OAuth client.
- **Mints stable message IDs** that survive folder moves: from the Message-ID header, or from a fingerprint of sender, recipients, subject and date when the header is missing. A reused or forged Message-ID is told apart by the same fingerprint.
- **Threads messages** by the References and In-Reply-To headers, then by a matching reply subject within 30 days.
- **Appends every change to a cursor-ordered log.** Consumers read it by polling, by Server-Sent Events, or by webhook, and replay from any cursor after being offline.
- **Executes actions idempotently** (client keys), journals each one, and can undo moves, flag changes, deletes, drafts and timers.
- **Proposes before it acts** when asked: a proposed action waits in a queue until approved or rejected.
- **Computes a trust level** per message from DMARC/DKIM results and prior correspondence. No model is ever involved.
- **Scopes every consumer** with a token that names its accounts, folder roles, event types and actions. A `propose_only` token's writes become proposals. A token can redact one-time codes, card numbers and IBANs from the bodies and snippets it reads.
- **Lets plug-ins publish** derived events (`classify.newsletter`, `extract.invoice`) onto the same log, under their own namespace.
- **Owns the clock**: schedule a timer, receive a `timer.fired` event. Snooze, follow-ups and scheduled send are built on it.
- **Indexes locally** in SQLite with full-text search. Bodies are fetched on demand.
- **Models folders as a set.** A message is in a set of folders, one on most servers, several on label providers or as copies. `set_folders` is the primitive and `move` is sugar for the one-to-one case.
- **Keeps engine-owned tags.** Labels that live in the engine and never on the mail server, such as `needs-reply` or `invoice.paid`, visible to every consumer that can see the message, searchable, journaled and undoable.
