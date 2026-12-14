# Embedding (`mcp-server-apollo/gateway`)

The gateway export is built for hosts that serve several teams from one
process and do their own per-user authorization:

```ts
import { createApolloGateway, apolloToolCatalog } from 'mcp-server-apollo/gateway';

const gateway = createApolloGateway({
  apiKey: teamApiKey,            // required; never read from the environment
  policy: { enableWrites: true }, // writes are off by default
});
const result = await gateway.callTool('search_contacts', { qKeywords: 'Jane' }, { caller: 'user-1' });
```

- It talks to `https://api.apollo.io` only and reads no `APOLLO_*` variable.
- `apolloToolCatalog` lists every tool with its risk level (`read` or
  `write`; none is `destructive`), the `broad` mark (no tool is broad) and
  every Apollo request it may make. The client refuses any other request.
- Errors are the server's own texts chosen by HTTP status. An error result
  carries `failure` (HTTP status, Apollo's request id when a response header
  gives one in the form of an id, the method and the path template), never
  Apollo's body.
- A key must be printable ASCII of at least 16 characters and may share no
  6-character piece with the server's own texts; every output is checked in
  its final form and withheld when it holds a piece of the key.

| Gateway tool | Risk | Apollo endpoint |
| --- | --- | --- |
| `search_capabilities` | read | — |
| `check_connection` | read | `GET /users/api_profile` |
| `companies_search` | read + 1 credit/page | `POST /mixed_companies/search` |
| `people_search` | read (master key) | `POST /mixed_people/api_search` |
| `person_enrich` | read + credits | `POST /people/match` |
| `people_bulk_enrich` | read + credits | `POST /people/bulk_match` |
| `org_enrich` | read + 1 credit | `GET /organizations/enrich` |
| `credit_usage` | read (usage needs a master key) | `GET /users/api_profile`, `POST /usage_stats/api_usage_stats` |
| `search_contacts`, `get_contact` | read | `POST /contacts/search`, `GET /contacts/{id}` |
| `search_accounts`, `get_account` | read | `POST /accounts/search`, `GET /accounts/{id}` |
| `search_deals`, `get_deal` | read | `GET /opportunities/search`, `GET /opportunities/{id}` |
| `search_tasks` | read | `POST /tasks/search` |
| `search_sequences` | read | `POST /emailer_campaigns/search` |
| `list_users` | read (master key) | `GET /users/search` |
| `list_email_accounts` | read | `GET /email_accounts` |
| `list_stages` | read | `GET /contact_stages`, `/account_stages`, `/opportunity_stages` |
| `pipeline_by_stage` | read, fixed answer form (`outputSchema`) | `GET /opportunity_stages`, then `GET /opportunities/search` for open deals (up to 5 pages of 100) and for deals closed this month (up to 2 pages). Open deals by stage in one currency, won this month; without `pipelineId` the only pipeline, and with several it asks for one; `pipeline` is null (Apollo gives no pipeline names) |
| `create_contact`, `update_contact` | write | `POST /contacts`, `PATCH /contacts/{id}` |
| `set_contact_stage`, `set_contact_owner` | write | `POST /contacts/update_stages`, `/contacts/update_owners` |
| `create_account`, `update_account`, `set_account_owner` | write | `POST /accounts`, `PATCH /accounts/{id}`, `POST /accounts/update_owners` |
| `create_deal`, `update_deal` | write | `POST /opportunities`, `PATCH /opportunities/{id}` |
| `create_task`, `complete_task` | write | `POST /tasks`, `POST /tasks/{id}/complete` |
| `add_contacts_to_sequence` | write (the sequence then sends email) | `POST /emailer_campaigns/{id}/add_contact_ids` |
| `finish_contacts_in_sequence` | write | `POST /emailer_campaigns/remove_or_stop_contact_ids` with `mode` `mark_as_finished` or `stop`, one sequence, up to 100 contacts; never `remove`, which takes the contacts' progress in the sequence with it |
| `merge_contacts` | destructive (cannot be undone) | `GET /contacts/{id}` for every contact, then `POST /duplicate_contacts/merge` with one group (the kept contact and up to 10 duplicates, so Apollo merges before it answers), then `GET /contacts/{id}` for each duplicate. `merged: true` only when the answer says `Successfully Merged` and every duplicate is gone (404, or marked deleted); otherwise `"unknown"`. The duplicates as they were come back in `before`. Apollo deletes the duplicates for good; needs an admin key. Refused when any contact is synced to a CRM (`salesforce_id`, `salesforce_contact_id`, `salesforce_lead_id` or `hubspot_vid` set, or left out), since a merge can delete its record and activity in Salesforce or HubSpot; such contacts are merged in Apollo or the CRM. Merges run one at a time in the process |

The owner of a contact or an account changes only through `set_contact_owner`
and `set_account_owner`; the create and update tools take no owner, so a host
can allow everyday edits without allowing a move to another user.

Apollo's API has no delete for contacts, accounts, deals or tasks; the only records the gateway removes are the duplicates of `merge_contacts`. Nothing manages users or settings, or
reveals phone numbers (a reveal needs a public webhook that would receive
personal data outside the host). An Apollo key can be scoped to selected
endpoints or set as a master key, which reaches every endpoint; tools whose
endpoint the key cannot reach fail with HTTP 403.
