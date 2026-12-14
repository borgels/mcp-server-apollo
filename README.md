# mcp-server-apollo

A [Model Context Protocol](https://modelcontextprotocol.io) server for the [Apollo.io](https://www.apollo.io) B2B
discovery and enrichment API. It lets Claude, or any other MCP-capable assistant, help sales and marketing find companies and people that fit, enrich contacts with emails and phone numbers, look up firmographics and keep an eye on credit use. Embedded in a host, it also does the everyday CRM work in Apollo: contacts, accounts, deals, tasks and sequences.

The server wraps Apollo's REST API with one account-level API key kept
server-side. The MCP server's own tools are read-only; the embeddable gateway
also covers the everyday CRM work (contacts, accounts, deals, tasks and
sequence enrollment) behind a host policy. The only tool that removes records is `merge_contacts`.

This is an independent, unofficial project. It is not developed, endorsed or supported by Apollo.io.

## What you can ask

The answers below are shortened. The companies, people and numbers are made up.

**"Find logistics companies in Denmark with 50 to 200 employees."**
> 64 companies, among them Fjordhavn Logistik (120 employees, Aarhus) and Nordic Freight Partners (85, Copenhagen). Page 1 of 3; each page costs 1 credit.

Uses `apollo_companies_search`.

**"Who is head of operations at Fjordhavn Logistik, and what is their email?"**
> Mette H. is Head of Operations. Enriched: mette.holm@fjordhavn.example (verified). That used 1 credit.

Uses `apollo_people_search` and `apollo_person_enrich`.

**"Enrich these 40 contacts from the trade fair list."**
> 36 found with a verified email, 4 not found. 36 credits used.

Uses `apollo_people_bulk_enrich`.

**"How many API calls have we used today?"**
> People enrichment: 412 of 2,000 per day. Company search: 38 of 600 per hour.

Uses `apollo_credit_usage`.

**"How does the pipeline look?"** *(embedded)*
> 14 open deals for 412,500 USD: Qualify 6 (98,000), Meeting 5 (189,500), Proposal 3 (125,000). Won this month: 2 for 61,000.

Uses `pipeline_by_stage` in the gateway.

**"Add the three contacts from today's meeting to the 'Q1 follow-up' sequence."** *(embedded, writes on)*
> Added to Q1 follow-up, sending from sales@northwind.example. The sequence then sends its emails on its own schedule.

Uses `search_sequences`, `list_email_accounts` and `add_contacts_to_sequence` in the gateway.

## What it covers

| Area | What the assistant can do |
|---|---|
| Discovery | Search companies and people |
| Enrichment | Emails and phone numbers for one or many people; company firmographics |
| Usage | Rate-limit usage per endpoint |
| CRM *(embedded)* | Contacts, accounts, deals and tasks: read, create, update, set stage and owner; sequences: enroll and finish; merge duplicate contacts |

Nothing deletes contacts, accounts, deals or tasks, manages users or settings, or reveals phone numbers through the gateway. Credit-consuming tools say what they cost. Every tool and what to know about Apollo's API is in [docs/tools.md](docs/tools.md).

## Quick start

Requires Node.js 22 or later and an Apollo API key (a master key for people search and usage). Build from source:

```bash
git clone https://github.com/borgels/mcp-server-apollo.git
cd mcp-server-apollo
npm ci
npm run build

# stdio transport (Claude Desktop, local MCP clients)
APOLLO_API_KEY=... node dist/transports/stdio.js

# streamable HTTP transport on :3000/mcp
APOLLO_API_KEY=... MCP_HTTP_TOKEN=... node dist/transports/http.js
```

Claude Code:

```bash
claude mcp add apollo \
  --env APOLLO_API_KEY=<key> \
  -- node /absolute/path/to/mcp-server-apollo/dist/transports/stdio.js
```

All settings and the HTTP transport are in [docs/configuration.md](docs/configuration.md).

## Security in short

- Every caller acts with one shared Apollo API key and its credits. Put per-user access control in a gateway in front of the server.
- The key is read from the environment only, sent only to Apollo over HTTPS, and redacted from errors and logs.
- The MCP server's tools are read-only; tools that cost credits say so, so the assistant can confirm the spend.
- Contacts are personal data, which reaches the language model your client uses.

The details are in [docs/security.md](docs/security.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Documentation

- [docs/tools.md](docs/tools.md): every tool and notes on Apollo's API.
- [docs/configuration.md](docs/configuration.md): settings and the HTTP transport.
- [docs/security.md](docs/security.md): protections and security model.
- [docs/embedding.md](docs/embedding.md): running the tools inside your own application (`./gateway`), with the CRM tools.
- [docs/development.md](docs/development.md): checks and the live smoke test.
- [CHANGELOG.md](CHANGELOG.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## License

The code is source-available under the [Functional Source License, Version 1.1, ALv2 Future License](LICENSE) (FSL-1.1-ALv2).

In plain words:

- **Allowed:** reading the code, running it, changing it, using it inside your own organisation (also commercially), using it for non-commercial education and research, and contributing changes back.
- **Not allowed:** making it, or something built from it, available to others as a commercial product or service that competes with it, for example a hosted service with the same functionality.
- **Becomes Apache-2.0:** each version is also licensed under the Apache License 2.0 from two years after it is released.
- **Earlier versions:** versions released before 0.3.0 were licensed under Apache-2.0 and remain so.

The terms in [LICENSE](LICENSE) are what apply; this summary does not replace them. See also [NOTICE](NOTICE).
