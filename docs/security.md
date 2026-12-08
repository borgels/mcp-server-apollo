# Security

## Protections

- The API key is read only from the server environment, sent only in the
  `x-api-key` header over HTTPS, and redacted from error messages and logs.
- Tool calls pass a policy allowlist; anything unlisted is denied.
- All tools are annotated read-only/non-destructive; credit-consuming tools
  state their cost in the description so agents confirm spend with the user.
- HTTP transport binds to loopback by default, validates `Origin` and (on
  loopback binds) `Host`, caps body size, and refuses to start on a
  non-loopback address without `MCP_HTTP_TOKEN`.
- Requests to Apollo never follow redirects, so the API key is not re-sent
  to another location; error bodies are read up to 64 KB and shortened.
- Rate limits: HTTP 429 is retried with jittered backoff honouring
  `retry-after`; bulk enrichment runs at low bounded concurrency because
  Apollo limits `bulk_match` hard (documented 20/min).

## Security model

- The server uses one shared Apollo API key for every caller. Anyone who can
  call its tools acts with that key's access and credits.
- `MCP_HTTP_TOKEN` is a single shared secret that authenticates callers of
  the HTTP endpoint; it does not identify individual users. Per-user
  authentication and authorization belong in an identity-aware gateway or
  proxy in front of this server.
- Access to a tool is access to the data that tool can reach with the shared
  key; the policy allowlist limits which tools exist, not which records a
  caller may see.
- The HTTP server does not terminate TLS. Run it on loopback or a private
  network, behind a TLS-terminating proxy when traffic leaves the host.
