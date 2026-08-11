# Deployment

The zero-dependency demo is container-ready.

## Docker

```bash
docker build -t signalroute .
docker run --rm -p 8787:8787 signalroute
```

Then open `http://localhost:8787`.

## Render / Railway / similar container hosts

Deploy the repository using the included `Dockerfile`. `render.yaml` is included as a starting point for Render.

The demo uses SQLite. For durable production hosting, mount a persistent disk and point `SIGNALROUTE_DB` at that disk. Without a persistent disk, a cloud host may reset the database when the container is replaced.

## Live HubSpot

Set:

- `HUBSPOT_ACCESS_TOKEN`
- `HUBSPOT_CLIENT_SECRET` for signature verification

Configure the CRM webhook target to:

`POST https://YOUR_HOST/api/webhooks/hubspot`

When HubSpot credentials are supplied, the optional API adapter can use a HubSpot contact `objectId` from a webhook to retrieve the contact's current properties, then write the approved lifecycle stage back to HubSpot.

## Live OpenAI

Set:

- `OPENAI_API_KEY`
- optionally `OPENAI_MODEL`

The OpenAI provider exposes three explicit function tools to the model:

- `get_company_snapshot`
- `get_buying_signals`
- `calculate_lead_score`

The default demo does not require a model key and uses the same three tools deterministically.
