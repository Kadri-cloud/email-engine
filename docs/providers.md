# Providers

[Back to the README](../README.md)

How to connect each kind of mailbox. Every example posts an account config to a running engine with the admin token `test`.

## IMAP with a password

```bash
curl -X POST http://127.0.0.1:8080/accounts \
  -H "authorization: Bearer test" -H "content-type: application/json" \
  -d '{"provider":"imap","address":"alice@example.com",
       "imap":{"host":"127.0.0.1","port":993,"secure":true,"user":"alice","pass":"pass","insecure_tls":true}}'
```

`insecure_tls` is for the self-signed certificate on the local test server. Leave it out for a real provider.

## JMAP

The same engine takes a JMAP account. Mail injected over IMAP shows up through JMAP, which is the point. With the bundled Stalwart test server:

```bash
node test/stalwart-setup.mjs bob pass      # Stalwart: creates the domain and account
node test/seed.mjs bob 6 127.0.0.1 1993    # seed Stalwart over IMAP

curl -X POST http://127.0.0.1:8080/accounts \
  -H "authorization: Bearer test" -H "content-type: application/json" \
  -d '{"provider":"jmap","address":"bob@example.com",
       "jmap":{"url":"http://127.0.0.1:8081/.well-known/jmap","user":"bob","pass":"pass"}}'

SMOKE_ACCOUNT=bob@example.com SMOKE_IMAP=127.0.0.1:1993:bob:pass node test/smoke.mjs
```

## Inbound SMTP (forwarded mail)

```bash
curl -X POST http://127.0.0.1:8080/accounts \
  -H "authorization: Bearer test" -H "content-type: application/json" \
  -d '{"provider":"inbound","address":"inbox@engine.test","inbound":{"host":"0.0.0.0","port":2525}}'
```

Point a forwarding rule at that address and port. Set `inbound.user` and `inbound.pass` to require SMTP AUTH. Messages are stored under the data directory, flags and permanent delete work, moves and drafts refuse, and every message is `unverified` because headers on forwarded mail cannot be trusted.

## IMAP with OAuth (Gmail, Microsoft 365, Stalwart)

Exchange Online no longer accepts passwords over IMAP and Gmail wants an app password. The IMAP adapter speaks XOAUTH2 and OAUTHBEARER instead: give it a refresh token in place of a password and it mints access tokens as needed, refreshing them before expiry or the moment a server refuses one. SMTP signs in with the same token.

```bash
node test/oauth.mjs google CLIENT_ID [CLIENT_SECRET]    # prints a Gmail API config and an IMAP config; one scope covers both
node test/oauth.mjs microsoft-imap CLIENT_ID [TENANT]   # Entra API permissions under "Office 365 Exchange Online": IMAP.AccessAsUser.All, SMTP.Send
```

The config is `imap.oauth` with `token_url`, `client_id`, an optional `client_secret`, `refresh_token` and, for Microsoft, `scope`; `imap.pass` and `smtp.pass` are left out. Exchange Online also needs SMTP AUTH enabled on the mailbox before it will accept a send. The `stalwart-imap-oauth` conformance target proves the whole flow against a real server: `test/stalwart-oauth.mjs` mints a refresh token from Stalwart's own OAuth server and every scenario, sending included, runs over that login.

## Gmail API and Microsoft Graph

Both are experimental and proven against mock servers only. Both need an OAuth client you create once. The helper runs the sign-in on your machine and prints the refresh token and the account config to post.

```bash
# Google Cloud: enable the Gmail API, create an OAuth client of type "Desktop app",
# add your address as a test user while the consent screen is in Testing mode.
node test/oauth.mjs google CLIENT_ID CLIENT_SECRET

# Entra: register an app, platform "Mobile and desktop applications", redirect http://localhost,
# allow public client flows, API permissions Mail.ReadWrite, Mail.Send, offline_access.
node test/oauth.mjs microsoft CLIENT_ID [TENANT]
```

What to expect: Gmail's labels appear as folders plus a virtual `ARCHIVE` meaning "in no system folder"; `has_attachments` is only known after a body fetch, because the metadata format carries no MIME structure. Graph lists top-level folders; a delete outside Deleted Items moves there first, so the adapter does that and then deletes. Both poll every `poll_seconds` (default 30). A public Gmail app needs Google's restricted-scope verification; a private one in Testing mode does not.

## Credentials at rest

Account passwords and tokens are encrypted in the database with AES-256-GCM under a key derived from `ENGINE_SECRET`. If that variable is not set, a secret is generated once and kept as `engine.secret` beside the database, so a copied database file is useless on its own. Keep the secret with your backups.
