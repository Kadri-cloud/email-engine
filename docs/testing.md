# Testing and conformance

[Back to the README](../README.md)

## Conformance suite

The same behavioural scenarios run against every adapter on a fresh engine per target, with mail changed behind the engine's back over a side channel. Each run writes [conformance/REPORT.md](../conformance/REPORT.md) and `conformance/report.json`: a scenario-by-target matrix, each server's capability descriptor and advertised extensions, measured latencies, and the quirks a developer targeting that server should know.

```bash
docker compose up -d && node test/stalwart-setup.mjs bob pass
node test/conformance.mjs                 # all targets in test/targets.json
node test/conformance.mjs dovecot-imap    # one target
```

Scenarios include exact event counts for arrival, external flag changes, moves and expunges, a 25-message flag storm, an offline catch-up (stop the engine, change the mailbox, restart, expect each change exactly once), and the token, redaction and proposal rules. Add a server by adding a target: an account config and a side channel.

Seven built-in targets: Dovecot and Stalwart over IMAP, Stalwart over IMAP with OAuth, Stalwart over JMAP, the inbound SMTP listener, and mock Gmail and Graph servers (`test/mock-gmail.mjs`, `test/mock-graph.mjs`) that implement the documented endpoints the adapters use, including history ids, delta tokens with removed entries, immutable ids and Graph's delete-to-Deleted-Items rule. Mocks prove the adapters' sync logic; they do not reproduce every provider quirk, which is what a live target with your credentials is for.

## Run it against your own provider

Create a throwaway mailbox at your provider, never your real one, then describe it in `test/targets.local.json` (git-ignored):

```json
[
  {
    "name": "my-provider",
    "server": "Example Mail over IMAP",
    "account": { "provider": "imap", "address": "test@example.net",
      "imap": { "host": "imap.example.net", "port": 993, "secure": true, "user": "test@example.net", "pass": "app-password" },
      "smtp": { "host": "smtp.example.net", "port": 587, "secure": false, "user": "test@example.net", "pass": "app-password" } },
    "side": { "kind": "imap", "host": "imap.example.net", "port": 993, "user": "test@example.net", "pass": "app-password" }
  }
]
```

```bash
node test/conformance.mjs my-provider
```

Without `"destructive": true` the suite never purges and only touches the messages it injects itself, and it deletes the local database it built for that account when it finishes. Add a second throwaway mailbox under `send_to` to exercise sending. The report then records your provider's capabilities, extensions, latencies and quirks.

## Development

```bash
npm test                      # unit tests (threading)
node test/smoke.mjs           # the scenarios against a running engine, one account
node test/idle-probe.mjs      # how a server delivers IDLE notifications under a burst
```

Layout: `src/schema.ts` (the specification as zod schemas), `src/store.ts` (SQLite), `src/adapter.ts` (the adapter interface), `src/imap.ts` (the only file that speaks IMAP/SMTP), `src/jmap.ts` (JMAP), `src/gmail.ts` (Gmail API), `src/graph.ts` (Microsoft Graph), `src/inbound.ts` (inbound SMTP), `src/oauth.ts` (refresh-token client), `src/sync.ts` (runners, event log, actions, journal, timers), `src/scope.ts` (tokens and redaction), `src/api.ts` (HTTP and SSE), `src/mcp.ts` (MCP server), `src/threading.ts` (subject and Message-ID normalisation, batch threading).

## Lessons from real mail servers

Kept here so nobody relearns them.

**A push that arrives mid-sync must be queued, not dropped.** The poll loop checks its dirty set before waiting.

**A long-lived IMAP connection's cached UIDNEXT only refreshes on SELECT.** New mail is always fetched with an open-ended `lastUid:*` range and the next UID is derived from what the server returns.

**A connection that keeps a mailbox selected can be served a stale view.** Dovecot answered a UID FETCH from the session's snapshot and returned 9 of 12 fresh messages. The work connection now re-selects for every call and deselects with a read-only EXAMINE plus CLOSE, inside the lock, because CLOSE on a read-write selection would expunge mail another client flagged as deleted.

**A message that vanishes from a folder is not a deletion until the other folders have been checked.** Another client may have moved it.

**A JMAP server behind Docker or a proxy advertises session URLs on a hostname only it can resolve.** The adapter rebases them onto the origin it actually reached, and it does so with plain string handling because a URL parser percent-encodes the `{accountId}` and `{blobId}` placeholders.
