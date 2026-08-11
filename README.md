# SignalRoute v2

**AI-assisted GTM workflow automation for inbound revenue teams.**

SignalRoute is a portfolio prototype built to explore the engineering patterns behind modern GTM systems: CRM event processing, deterministic lead enrichment, explainable qualification/scoring, account research, tool-assisted workflow automation, personalized outreach, human approval, routing, CRM synchronization, metrics, auditability, and evals.

It is deliberately honest about scope. The default demo is fully runnable without paid vendor accounts: enrichment is simulated, CRM synchronization is mocked, and demo pipeline values are estimates rather than actual generated revenue. HubSpot and OpenAI adapters are optional and require credentials.

## Demo

![Revenue queue after lead processing](docs/assets/revenue-queue.png)

Revenue queue after a lead has been enriched, scored, routed, and moved into human review.

![Human review and agent trace](docs/assets/human-review.png)

Human approval gate with generated outreach, agent tool trace, and audit history.

![Qualification evaluations](docs/assets/evaluations.png)

Qualification eval dashboard showing expected vs. actual routing behavior.

## What v2 adds

- **SQLite persistence** so lead state survives restarts
- **Human-in-the-loop approval** before CRM synchronization
- **Editable AI outreach** with approve / reject workflow
- **Agent tool trace** showing company, buying-signal, and score tools used during research
- **GTM metrics** including qualification rate, approval state, and clearly labeled estimated demo pipeline
- **Visible eval dashboard** with representative qualification cases
- **Optional HubSpot contact adapter** for webhook object lookup + lifecycle write-back when credentials are supplied
- **Optional webhook signature validation**
- **Optional OpenAI function-tool loop** with deterministic fallback
- **Docker / Render-ready deployment path**

## Workflow

```text
HubSpot / inbound CRM event
        ↓
Deterministic enrichment layer
        ↓
Explainable qualification + score
        ↓
Agent research
  ├─ get company snapshot
  ├─ get buying signals
  └─ calculate lead score
        ↓
Recommended route + personalized outreach
        ↓
HUMAN REVIEW
  ├─ edit
  ├─ reject
  └─ approve
        ↓
CRM write-back
        ↓
Metrics + audit trail
```

## Run the verified demo

Requires Node.js 22+ because the demo uses Node's built-in SQLite module.

```bash
npm run demo
```

Open:

`http://localhost:8787`

No npm install, OpenAI key, HubSpot account, or paid enrichment provider is required.

Run the end-to-end verification:

```bash
npm run demo:test
```

## Demo behavior

The default demo uses:

- local deterministic enrichment
- deterministic lead scoring/routing
- explicit deterministic research tools
- SQLite persistence
- mock HubSpot write-back after human approval

This means a reviewer can exercise the entire product without configuring external services.

## Optional live integrations

### HubSpot

Set:

```env
HUBSPOT_ACCESS_TOKEN=...
HUBSPOT_CLIENT_SECRET=...
```

When HubSpot credentials are supplied, the optional API adapter can accept a HubSpot CRM webhook, retrieve contact properties from the webhook `objectId`, and update the approved contact lifecycle stage.

### OpenAI

Set:

```env
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5-mini
```

The OpenAI provider uses explicit function tools for company context, buying signals, and deterministic scoring. The model generates research/outreach; scoring and routing remain deterministic.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Integration + persistence mode |
| GET | `/api/leads` | Revenue queue |
| GET | `/api/metrics` | GTM demo metrics |
| GET | `/api/evals` | Qualification eval results |
| POST | `/api/leads/:id/process` | Enrich, score, research, route |
| PATCH | `/api/leads/:id/outreach` | Human-edit suggested outreach |
| POST | `/api/leads/:id/approve` | Approve and sync CRM |
| POST | `/api/leads/:id/reject` | Reject without CRM sync |
| POST | `/api/webhooks/hubspot` | Accept inbound CRM event |
| POST | `/api/demo/reset` | Restore demo data |

## Architecture

The business workflow keeps external integration boundaries isolated:

```text
Enrichment layer  → deterministic demo enrichment / Clay or Apollo adapter later
AiProvider        → deterministic / OpenAI
CRM adapter       → mock / HubSpot
Persistence       → SQLite
```

That separation is the point of the project: external GTM vendors can change without rewriting qualification and routing behavior.

## Evaluation

The project includes representative lead personas with expected priority tiers. The same scoring pipeline used by the application is run against the eval set and exposed in the UI.

This is intentionally small, but it demonstrates a core GTM engineering habit: **build a system, measure it, and keep the automation inspectable.**

## Tech

React · TypeScript · Vite · Node.js · Express · SQLite · OpenAI-ready function tools · HubSpot-ready CRM adapter · Vitest · Docker

## Scope

SignalRoute is a portfolio prototype, not a claim of production RevOps tenure or paid-vendor experience. The default enrichment data is simulated and the no-key demo uses mock CRM sync. Live adapter code is isolated so credentials can be added without changing core GTM logic.
