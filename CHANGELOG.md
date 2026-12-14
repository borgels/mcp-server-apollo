# Changelog

## 0.6.0 (2026-12-14)

- Gateway: new read tool `pipeline_by_stage` with a fixed answer form
  (`outputSchema` in the definition and the catalog, `structuredContent` in the
  answer, the same JSON in the text). The open deals (not won or lost) of one
  pipeline by stage, in the pipeline's own stage order (`display_order`) with
  empty stages, at most 12; `totals` over every open deal; `wonThisMonth`:
  deals marked won with a close date in the current calendar month (Denmark).
  Amounts are summed in whole cents in one currency, the one most deals have;
  open deals in another currency, or without one, are counted in
  `notInCurrency`. Without `pipelineId` it uses the only pipeline; with several
  it asks for a `pipelineId`, since Apollo's API does not say which one is
  the default. Close dates given as a timestamp are counted in Danish time;
  `pipeline` is always null, since the API gives no pipeline names. Reads at
  most 500 open and 200 won deals; `complete` is false beyond that. Only sums,
  counts and stage names leave the server.
- An answer in a fixed form that redaction would have to change (a sum that
  shares a piece of the API key) is withheld as a whole, so the form never
  breaks.
- `GatewayToolDefinition` and `GatewayToolCatalogEntry` have an optional
  `outputSchema`.

## 0.5.1 (2026-11-30)

- CI and publish workflows check out the code with `persist-credentials: false`,
  so the GitHub token is not left in the checkout. No change to the server itself.

## 0.5.0 (2026-11-29)

- Gateway: new tool `merge_contacts` (`riskLevel: 'destructive'`): merges up
  to 10 duplicate contacts into one that is kept, as one group, so Apollo
  merges before it answers. Every contact is read first (an unknown or
  repeated id refuses, sending nothing) and the duplicates come back as they
  were in `before`; after the merge each duplicate is read again: `merged:
  true` only when Apollo answered `Successfully Merged` and every duplicate is
  gone, otherwise `merged: "unknown"` with a fixed note. A contact synced to
  a CRM is refused (`salesforce_id`, `salesforce_contact_id`,
  `salesforce_lead_id` or `hubspot_vid` set, or any of them left out), since a
  merge can delete its record and activity in the CRM; merges run one at a
  time in the process.
- Gateway: new tool `finish_contacts_in_sequence` (`write`): `finish` or
  `stop` up to 100 contacts in one sequence. The mode that removes contacts
  from a sequence, and their progress with it, is not offered.
- Apollo's API has no delete for contacts, accounts, deals or tasks, so none
  is offered.
- `package-lock.json` carries the package version again.

## 0.4.1 (2026-11-27)

- `apollo_create_account` and `apollo_update_account` no longer take `ownerId`.
  The owner of a contact or an account changes only through
  `apollo_set_contact_owner` and `apollo_set_account_owner`, so a host can
  allow everyday edits without allowing a move to another user.

## 0.4.0 (2026-11-27)

The embeddable gateway (`mcp-server-apollo/gateway`) is rebuilt for
multi-tenant hosts and gains the everyday sales work in the team's own Apollo
data. The MCP server's own tools are unchanged.

- `createApolloGateway({ apiKey, fetchImpl?, timeoutMs?, policy? })`: the key
  is required and never read from the environment; the gateway talks to
  `https://api.apollo.io` only and reads no `APOLLO_*` variable.
- Key admission and the sink check: a key must be printable ASCII of at least
  16 characters and share no 6-character piece with the server's own texts;
  every output (tool list, results, audit records, construction errors) is
  checked in its final form and replaced by a fixed fallback when it holds a
  piece of the key.
- Host policy per instance (`enableWrites`, `disabledTools`, `audit`), every
  call in a scope of its own; writes are off unless the host enables them.
- `apolloToolCatalog`: a deeply frozen catalog with each tool's risk level,
  `broad` mark (no tool is broad) and every Apollo request it may make. The
  client refuses a request the tool did not declare.
- Errors are our own texts chosen by HTTP status; an error result carries
  `failure` metadata (HTTP status, request id from a response header in the
  form of one, method and path template), never Apollo's body.
- New read tools: `check_connection`, `search_contacts`, `get_contact`,
  `search_accounts`, `get_account`, `search_deals`, `get_deal`,
  `search_tasks`, `search_sequences`, `list_users`, `list_email_accounts`,
  `list_stages`. `credit_usage` now also reports the remaining credits.
- New write tools: `create_contact`, `update_contact`, `set_contact_stage`,
  `set_contact_owner`, `create_account`, `update_account`,
  `set_account_owner`, `create_deal`, `update_deal`, `create_task`,
  `complete_task`, `add_contacts_to_sequence`. None deletes anything.
- CRM answers are projected onto an allowlist of fields; a mailbox's sending
  credentials are never passed on.
- The gateway has no phone reveal and no `webhook_result`: a reveal needs a
  public webhook that receives personal data outside the host.


## 0.3.0 (2026-11-21)

- License changed from Apache-2.0 to the Functional Source License, Version 1.1,
  ALv2 Future License (FSL-1.1-ALv2). You may read, run, modify and use the code
  internally and contribute changes; offering it as a competing commercial
  product or service is not allowed. Each version becomes Apache-2.0 two years
  after its release. Versions released before 0.3.0 remain under Apache-2.0
  (see `NOTICE`).

## 0.2.0 (2026-11-16)

HTTP transport hardening, upstream client hardening and dependency updates.

- The HTTP transport refuses to start on a non-loopback bind address, or with
  `MCP_ALLOW_ANY_ORIGIN=true`, unless `MCP_HTTP_TOKEN` is set.
  `MCP_HTTP_ALLOW_UNAUTHENTICATED=true` overrides this explicitly.
- `MCP_HTTP_TOKEN` must be at least 32 printable ASCII characters.
- `PORT`, `MCP_MAX_BODY_BYTES`, `APOLLO_TIMEOUT_MS` and boolean flags are
  validated at startup; invalid values stop the server instead of silently
  disabling a limit.
- Failed authentication is throttled per client address (HTTP 429 with
  `Retry-After`); valid tokens are never throttled. New variables
  `MCP_AUTH_FAILURE_LIMIT` (default 20, `0` disables) and
  `MCP_AUTH_FAILURE_WINDOW_MS` (default 60000).
- `Host` header check on loopback binds; new variable `MCP_ALLOWED_HOSTS`.
- HTTP 401 carries `WWW-Authenticate: Bearer`; invalid JSON gets HTTP 400 (JSON-RPC
  parse error) instead of 500; oversized bodies get 413 before being read.
- New unauthenticated `GET /healthz`; graceful shutdown on SIGTERM/SIGINT.
- Requests to Apollo use `redirect: 'manual'`: a redirect is reported as an
  error and the API key is never re-sent to another location.
- Error bodies are read up to 64 KB; upstream text in errors is redacted
  (including the configured key by value) before it is shortened, and error
  URLs no longer include the query string.
- The server reports the package version.
- Dependency updates (`@modelcontextprotocol/sdk` 1.32, `zod` 4.6) and
  overrides for patched transitive packages.

Upgrade notes: deployments that bind to `0.0.0.0` must set `MCP_HTTP_TOKEN`
(32+ characters) or the server exits at startup. Check that numeric variables
hold plain integers. A server bound to a loopback address behind a reverse
proxy that forwards the public `Host` header now answers 403 on `/mcp` until
that host name is listed in `MCP_ALLOWED_HOSTS`.

## 0.1.0 (2026-07-13)

Initial release.

- Tools: `apollo_search_capabilities`, `apollo_companies_search`,
  `apollo_people_search`, `apollo_person_enrich`, `apollo_people_bulk_enrich`,
  `apollo_org_enrich`, `apollo_webhook_result`, `apollo_credit_usage`.
- Company search preserves Apollo's `organizations` vs `accounts` split (CRM
  dedupe) and passes `pagination` through unchanged; slim default field
  projection with `fields[]` dot-path overrides on all data tools.
- Bulk people enrichment chunks into Apollo-sized `bulk_match` calls (10),
  fans out with bounded concurrency, retries HTTP 429 with jittered backoff,
  isolates per-item failures, and reports MCP progress notifications.
- Asynchronous phone reveals surfaced honestly: `webhookUrl` enforced,
  `request_id` returned, `apollo_webhook_result` poll tool included.
- Policy allowlist, JSONL audit log (hashed targets), secret redaction,
  stdio + streamable HTTP transports, embeddable gateway export.
