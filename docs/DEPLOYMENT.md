# Deployment

The zero-dependency demo is container-ready. The container runs only the standalone demo: simulated data, draft-only outreach, mock CRM sync, no credentials, and no sending capability. Anyone who can reach a deployed demo can process, approve, reject, and reset its fictional leads, so treat a public deployment as a public sandbox.

## Docker

```bash
docker build -t signalroute .
docker run --rm -p 8787:8787 signalroute
```

Then open `http://localhost:8787`.

## Render / Railway / similar container hosts

Deploy the repository using the included `Dockerfile`. `render.yaml` is included as a starting point for Render.

The demo uses SQLite. For durable hosting, mount a persistent disk and point `SIGNALROUTE_DB` at that disk. Without a persistent disk, a cloud host may reset the database when the container is replaced. Locally, the demo binds to `127.0.0.1` by default; the Dockerfile sets `HOST=0.0.0.0` because containers must bind all interfaces to be reachable through a published port.

## Live HubSpot (API build only)

The Docker image and standalone demo never contact HubSpot. Live mode exists only in `apps/api`, which has no authentication and binds to loopback by default. Do not expose it publicly without adding authentication.

Set:

- `HUBSPOT_ACCESS_TOKEN`
- `HUBSPOT_CLIENT_SECRET` for signature verification (strongly recommended; without it, anyone who can reach the API can inject leads)

Configure the CRM webhook target to:

`POST https://YOUR_HOST/api/webhooks/hubspot`

When HubSpot credentials are supplied, the optional API adapter can use a HubSpot contact `objectId` from a webhook to retrieve the contact's current properties, then, after human approval, search by email and write the lifecycle stage back to HubSpot. Approving never sends a message.

## Live OpenAI (API build only)

Set:

- `OPENAI_API_KEY`
- optionally `OPENAI_MODEL`

When configured, lead first name, title, company, simulated enrichment, and tool results are sent to OpenAI to draft the brief and outreach. The standalone demo ignores this setting.

The OpenAI provider exposes three explicit function tools to the model:

- `get_company_snapshot`
- `get_buying_signals`
- `calculate_lead_score`

The default demo does not require a model key, uses the same three tools deterministically, and generates the outreach draft from a template.
