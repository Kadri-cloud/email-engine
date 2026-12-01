# Working in this repository as a coding agent

This file is for AI coding agents. People should start with [CONTRIBUTING.md](CONTRIBUTING.md); the same rules apply to both.

## What this is

A self-hosted engine that syncs mailboxes into SQLite, exposes one ordered event log over HTTP, and lets consumers act through journaled, approvable, undoable actions. An MCP server (`src/mcp.ts`) is a thin client of that HTTP API. TypeScript, ESM, Node 22 or newer.

## Commands

```bash
npm install
npm run build        # tsc, output in dist/
npm test             # builds, then runs the unit tests in dist/**/*.test.js
npm run spec         # regenerates spec/*.json from src/schema.ts
```

Run `npm test` before and after a change. On Windows do not run `node --test dist/`: it executes `dist/index.js` and starts a server.

The scenario suite needs Docker:

```bash
docker compose up -d
node test/stalwart-setup.mjs bob pass
node test/conformance.mjs            # every target, no argument
```

Always run it with no target argument. It rewrites `conformance/REPORT.md` on every run, and a single-target run would drop the other columns. It keeps its own databases under `data/conformance/` in the folder you run it from. `stalwart-setup.mjs` can fail on a Docker volume that was used before; skip it if the `bob` and `carol` accounts already exist.

## Rules that are easy to break

- **Never run tests against a real mailbox.** Use the bundled Dovecot and Stalwart servers. `test/targets.local.json` is for a person's own throwaway mailbox and is never yours to create.
- **Leave the developer's database alone.** `./data` holds it. An engine you start for a test gets a fresh directory through `ENGINE_DATA`, and nothing you do should delete or rewrite what is already in `./data`.
- **One file per protocol.** IMAP and SMTP live in `src/imap.ts`, JMAP in `src/jmap.ts`, and so on. Nothing above `src/adapter.ts` may know which protocol is underneath.
- **No language model in the core.** Anything that needs judgement is a plug-in that publishes derived events.
- **The authorization tests are the contract.** `src/api.test.ts` pins who may approve, undo, send and delete. If a change makes one of them fail, the change is wrong, not the test.
- **Schema changes need an issue first.** That covers the event envelope, the seven event types, the actions, the token schema and the capability descriptor. If `src/schema.ts` changes, run `npm run spec` and commit the result.
- **`better-sqlite3` is pinned to major 12.** Do not bump the major without running the whole suite on Node 22.

## Where things are

`src/schema.ts` (the specification as zod schemas), `src/store.ts` (SQLite), `src/sync.ts` (account runners, event log, actions, journal, timers), `src/scope.ts` (tokens and redaction), `src/api.ts` (HTTP and SSE), `src/mcp.ts` (MCP server), one adapter file per protocol. More in [docs/testing.md](docs/testing.md).

## A good pull request

- Says what changed in behaviour, in one or two sentences.
- Comes with a test that fails without the change.
- Touches sync, actions or an adapter? Include the regenerated conformance report.
- Adds a new server quirk? Make it a scenario in `test/scenarios.mjs`, so it stays fixed.
