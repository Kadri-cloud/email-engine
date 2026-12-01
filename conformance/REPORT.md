# Conformance report

Generated 2026-12-01T06:41:26.786Z by email-engine 0.1.0-beta.0. One fresh engine per target; the same scenarios for every adapter. ✓ passed, ✗ failed, n/a = the capability does not exist on that target.

| Scenario | dovecot-imap | stalwart-imap | stalwart-imap-oauth | stalwart-jmap | gmail-mock | graph-mock | inbound-smtp |
| --- | --- | --- | --- | --- | --- | --- | --- |
| initial sync: exactly the 3 seeded messages, reply threaded (2 threads) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| arrival: exactly one message.received and one thread.updated, with trust | ✓ 633 ms | ✓ 214 ms | ✓ 220 ms | ✓ 209 ms | ✓ 210 ms | ✓ 415 ms | ✓ 205 ms |
| search: full-text finds body text from the sync-time snippet | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| body: fetched on demand from the server and parsed | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| set_flags via the engine: one message.updated with before/after | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| flag change from another client arrives as message.updated | ✓ 211 ms | ✓ 215 ms | ✓ 210 ms | ✓ 1035 ms | ✓ 1249 ms | ✓ 1032 ms | n/a |
| move via the engine to archive, then undo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n/a |
| set_folders: a message in two folders at once, then undo back to one | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n/a |
| tags: engine-owned tags set, searched, listed, scoped and undone | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| move from another client: one message.updated, no received, no deleted | ✓ 426 ms out | ✓ 213 ms out | ✓ 205 ms out | ✓ 826 ms out | ✓ 2090 ms out | ✓ 1874 ms out | n/a |
| expunge from another client: exactly one message.deleted | ✓ 621 ms | ✓ 209 ms | ✓ 206 ms | ✓ 837 ms | ✓ 1860 ms | ✓ 2070 ms | n/a |
| idempotency: same client_key returns the same action | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| propose -> approve: delete to trash only after approval, then undo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n/a |
| permanent delete: exactly one message.deleted | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| reject: a rejected proposal never touches the server | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| create_draft: lands in Drafts as a draft, threaded with its parent, then undone | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n/a |
| attachments: listed on the message and downloadable byte for byte | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| send: delivered to another mailbox, marked machine-sent, copy filed in Sent | n/a | ✓ | ✓ | ✓ | n/a | n/a | n/a |
| schedule_timer: fires as timer.fired with the payload | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| flag storm: 25 flag changes from another client arrive as exactly 25 updates | ✓ 659 ms for 25 | ✓ 338 ms for 25 | ✓ 334 ms for 25 | ✓ 986 ms for 25 | ✓ 2151 ms for 25 | ✓ 2182 ms for 25 | n/a |
| tokens: scoped token sees only allowed types in allowed folders; propose_only writes queue; forbidden verbs 403 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| redaction: one-time codes and card numbers masked for the scoped token, raw for admin, snippet too | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| folder scope: a message moved out of the allowed folder disappears for the scoped token, and returns | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | n/a |
| publish: a plug-in token appends a derived event; core types reserved; non-publishers refused | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| tokens: expired and deleted tokens are unauthorized | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| cursor log: strictly increasing, no gaps | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| offline catch-up: changes made while the engine was down arrive exactly once after restart | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |

## Targets

### dovecot-imap

Dovecot 2.4 (docker dovecot/dovecot:latest)

Capability descriptor:

```json
{"folders":"folders","push":"idle","incremental_sync":"qresync","undo_send_seconds":0,"server_rules":"none","max_connections":5,"send_limit_per_day":null,"threads":"none","permanent_delete":true,"sent_copy":"client"}
```

IMAP extensions advertised: IMAP4rev1 IMAP4rev2 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE SORT SORT=DISPLAY THREAD=REFERENCES THREAD=REFS THREAD=ORDEREDSUBJECT MULTIAPPEND URL-PARTIAL CATENATE UNSELECT CHILDREN NAMESPACE UIDPLUS LIST-EXTENDED I18NLEVEL=1 CONDSTORE QRESYNC ESEARCH ESORT SEARCHRES WITHIN CONTEXT=SEARCH LIST-STATUS BINARY MOVE REPLACE SNIPPET=FUZZY PREVIEW=FUZZY PREVIEW SPECIAL-USE STATUS=SIZE SAVEDATE COMPRESS=DEFLATE INPROGRESS NOTIFY LITERAL+ UTF8=ACCEPT FILTER=SIEVE

- Push: idle, 633 ms to message.received
- A message moved into the inbox by another client took 29367 ms to be noticed (server notifies late for mail copied into an already-seen state)
- 25 external flag changes delivered in 659 ms
- Incremental sync: qresync; expunge detection: VANISHED
- Folder model: folders; roles: archive=Archive, drafts=Drafts, inbox=INBOX, spam=Junk, sent=Sent, trash=Trash
- Threads: none
- Sent copy filed by: client

Measurements: push_ms=633, external_flag_ms=211, external_move_out_ms=426, external_move_in_ms=29367, external_expunge_ms=621, storm_ms=659

### stalwart-imap

Stalwart 0.13.3 over IMAP (docker stalwartlabs/stalwart:v0.13.3)

Capability descriptor:

```json
{"folders":"folders","push":"idle","incremental_sync":"qresync","undo_send_seconds":0,"server_rules":"none","max_connections":5,"send_limit_per_day":null,"threads":"none","permanent_delete":true,"sent_copy":"client"}
```

IMAP extensions advertised: IMAP4rev2 IMAP4rev1 ENABLE SASL-IR LITERAL+ ID UTF8=ACCEPT JMAPACCESS IDLE NAMESPACE CHILDREN MULTIAPPEND BINARY UNSELECT ACL UIDPLUS ESEARCH WITHIN SEARCHRES SORT THREAD=REFERENCES LIST-EXTENDED LIST-STATUS ESORT SORT=DISPLAY SPECIAL-USE CREATE-SPECIAL-USE MOVE CONDSTORE QRESYNC UNAUTHENTICATE STATUS=SIZE OBJECTID PREVIEW QUOTA QUOTA=RES-STORAGE

- Push: idle, 214 ms to message.received
- 25 external flag changes delivered in 338 ms
- Incremental sync: qresync; expunge detection: VANISHED
- Folder model: folders; roles: archive=Archive, trash=Deleted Items, drafts=Drafts, inbox=INBOX, spam=Junk Mail, sent=Sent Items
- Threads: none
- Sent copy filed by: client

Measurements: push_ms=214, external_flag_ms=215, external_move_out_ms=213, external_move_in_ms=214, external_expunge_ms=209, storm_ms=338

### stalwart-imap-oauth

Stalwart 0.13.3 over IMAP with OAuth (XOAUTH2/OAUTHBEARER, refresh token from Stalwart's own token endpoint; docker stalwartlabs/stalwart:v0.13.3)

Capability descriptor:

```json
{"folders":"folders","push":"idle","incremental_sync":"qresync","undo_send_seconds":0,"server_rules":"none","max_connections":5,"send_limit_per_day":null,"threads":"none","permanent_delete":true,"sent_copy":"client"}
```

IMAP extensions advertised: IMAP4rev2 IMAP4rev1 ENABLE SASL-IR LITERAL+ ID UTF8=ACCEPT JMAPACCESS IDLE NAMESPACE CHILDREN MULTIAPPEND BINARY UNSELECT ACL UIDPLUS ESEARCH WITHIN SEARCHRES SORT THREAD=REFERENCES LIST-EXTENDED LIST-STATUS ESORT SORT=DISPLAY SPECIAL-USE CREATE-SPECIAL-USE MOVE CONDSTORE QRESYNC UNAUTHENTICATE STATUS=SIZE OBJECTID PREVIEW QUOTA QUOTA=RES-STORAGE

- Push: idle, 220 ms to message.received
- 25 external flag changes delivered in 334 ms
- Incremental sync: qresync; expunge detection: VANISHED
- Folder model: folders; roles: archive=Archive, trash=Deleted Items, drafts=Drafts, inbox=INBOX, spam=Junk Mail, sent=Sent Items
- Threads: none
- Sent copy filed by: client

Measurements: push_ms=220, external_flag_ms=210, external_move_out_ms=205, external_move_in_ms=204, external_expunge_ms=206, storm_ms=334

### stalwart-jmap

Stalwart 0.13.3 over JMAP (docker stalwartlabs/stalwart:v0.13.3)

Capability descriptor:

```json
{"folders":"labels","push":"jmap","incremental_sync":"delta","undo_send_seconds":0,"server_rules":"sieve","max_connections":10,"send_limit_per_day":null,"threads":"native","permanent_delete":true,"sent_copy":"server"}
```

IMAP extensions advertised: IMAP4rev2 IMAP4rev1 ENABLE SASL-IR LITERAL+ ID UTF8=ACCEPT JMAPACCESS IDLE NAMESPACE CHILDREN MULTIAPPEND BINARY UNSELECT ACL UIDPLUS ESEARCH WITHIN SEARCHRES SORT THREAD=REFERENCES LIST-EXTENDED LIST-STATUS ESORT SORT=DISPLAY SPECIAL-USE CREATE-SPECIAL-USE MOVE CONDSTORE QRESYNC UNAUTHENTICATE STATUS=SIZE OBJECTID PREVIEW QUOTA QUOTA=RES-STORAGE

- Push: jmap, 209 ms to message.received
- 25 external flag changes delivered in 986 ms
- Incremental sync: delta; expunge detection: Email/changes
- Folder model: labels; roles: inbox=Inbox, trash=Deleted Items, spam=Junk Mail, drafts=Drafts, sent=Sent Items, sent=Sent, trash=Trash, archive=Archive
- Threads: native
- Sent copy filed by: server

Measurements: push_ms=209, external_flag_ms=1035, external_move_out_ms=826, external_move_in_ms=409, external_expunge_ms=837, storm_ms=986

### gmail-mock

Mock Gmail API (test/mock-gmail.mjs): labels, history.list, drafts, send. Documented shapes, not Google's quirks

Capability descriptor:

```json
{"folders":"labels","push":"none","incremental_sync":"history","undo_send_seconds":0,"server_rules":"gmail_filters","max_connections":15,"send_limit_per_day":500,"threads":"native","permanent_delete":true,"sent_copy":"server"}
```

- Push: none, 210 ms to message.received
- 25 external flag changes delivered in 2151 ms
- Incremental sync: history; expunge detection: UID set comparison
- Folder model: labels; roles: archive=Archive, drafts=DRAFT, inbox=INBOX, sent=SENT, spam=SPAM, trash=TRASH
- Threads: native
- Sent copy filed by: server

Measurements: push_ms=210, external_flag_ms=1249, external_move_out_ms=2090, external_move_in_ms=1453, external_expunge_ms=1860, storm_ms=2151

### graph-mock

Mock Microsoft Graph (test/mock-graph.mjs): well-known folders, per-folder delta, move, MIME create, sendMail. Documented shapes, not Microsoft's quirks

Capability descriptor:

```json
{"folders":"folders","push":"none","incremental_sync":"delta","undo_send_seconds":0,"server_rules":"none","max_connections":4,"send_limit_per_day":null,"threads":"hint","permanent_delete":true,"sent_copy":"server"}
```

- Push: none, 415 ms to message.received
- 25 external flag changes delivered in 2182 ms
- Incremental sync: delta; expunge detection: Email/changes
- Folder model: folders; roles: inbox=Inbox, sent=Sent Items, drafts=Drafts, trash=Deleted Items, spam=Junk Email, archive=Archive
- Threads: hint
- Sent copy filed by: server

Measurements: push_ms=415, external_flag_ms=1032, external_move_out_ms=1874, external_move_in_ms=1447, external_expunge_ms=2070, storm_ms=2182

### inbound-smtp

The engine's own inbound SMTP listener (forwarded mail)

Capability descriptor:

```json
{"folders":"folders","push":"smtp","incremental_sync":"none","undo_send_seconds":0,"server_rules":"none","max_connections":1,"send_limit_per_day":null,"threads":"none","permanent_delete":true,"sent_copy":"client"}
```

- Push: smtp, 205 ms to message.received
- Incremental sync: none; expunge detection: n/a
- Folder model: folders; roles: inbox=Inbox
- No archive folder by default
- Threads: none
- Sent copy filed by: client

Measurements: push_ms=205

