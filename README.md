# SignalRoute v2

**GTM workflow automation prototype for inbound revenue teams, with optional AI research.**

SignalRoute is a portfolio prototype built to explore the engineering patterns behind modern GTM systems: CRM event processing, simulated lead enrichment, explainable qualification and scoring, account research, tool-assisted workflow automation, outreach drafting, human approval, routing, CRM synchronization, metrics, auditability, and evals.

It is deliberately honest about scope. The default demo is fully runnable without paid vendor accounts: enrichment is simulated, outreach is a template-generated draft, CRM synchronization is mocked, and demo pipeline values are estimates rather than actual generated revenue. **SignalRoute never sends email or messages in any mode.** HubSpot and OpenAI adapters exist only in the separate API build, are optional, and require your own credentials.

## Download for Windows

**[Download SignalRoute for Windows (latest release)](https://github.com/Kyla-Zeit/signalroute/releases/latest)**

1. Download `SignalRoute-Windows.zip` from the latest release.
2. Unzip it anywhere, keeping all of the files together in one folder.
3. Double-click `START-SignalRoute.bat` — your browser opens `http://127.0.0.1:8787`.

No account, API key, internet connection, or install is needed: the Node runtime is bundled, and SignalRoute runs locally only (`127.0.0.1`). This is a demo build — enrichment is simulated, outreach is a template-generated draft, CRM synchronization is mocked locally, and nothing is emailed or sent anywhere. Real outreach would require CASL consent, sender identification, and unsubscribe handling, none of which is implemented.

## Demo

Screenshots predate the current demo banner and honest labels: the current build says simulated enrichment, template-generated draft, and mock CRM sync where these images show older AI wording.

![Revenue queue after lead processing](docs/assets/revenue-queue.png)

Revenue queue after a fictional lead has been through simulated enrichment, scoring, and routing into human review.

![Human review and research tool trace](docs/assets/human-review.png)

Human approval gate with the outreach draft, research tool trace, and audit history.

![Qualification evaluations](docs/assets/evaluations.png)

Qualification eval dashboard showing expected vs. actual routing behaviour.

## What v2 adds

- **SQLite persistence** so lead state survives restarts
- **Human-in-the-loop approval** before CRM synchronization
- **Editable outreach draft** with an approve / reject workflow; approval never sends a message
- **Research tool trace** showing the company, buying-signal, and score tool results used during research
- **GTM metrics** including qualification rate, approval state, and clearly labelled estimated demo pipeline
- **Visible eval dashboard** with representative qualification cases
- **Optional HubSpot contact adapter** for webhook object lookup + lifecycle write-back when credentials are supplied
- **Optional webhook signature validation**
- **Optional OpenAI function-tool loop** with deterministic fallback
- **Docker / Render-ready deployment path**

## Workflow

```text
HubSpot / inbound CRM event
        ↓
Simulated enrichment
        ↓
Explainable qualification + score
        ↓
Research (template draft in demo)
  ├─ get company snapshot
  ├─ get buying signals
  └─ calculate lead score
        ↓
Recommended route + outreach draft (never sent)
        ↓
HUMAN REVIEW
  ├─ edit draft
  ├─ reject draft
  └─ approve draft
        ↓
CRM write-back (mock in demo)
        ↓
Metrics + audit trail
```

## Run the verified demo

Requires Node.js 22.5 or newer because the demo uses Node's built-in SQLite module. No `npm install` is needed for the standalone demo.

```bash
npm run demo
```

Open:

`http://localhost:8787`

No npm install, OpenAI key, HubSpot account, or paid enrichment provider is required. The demo binds to `127.0.0.1` by default, so it is reachable only from your own machine.

Run the end-to-end verification:

```bash
npm run demo:test
```

## Demo behaviour

The default demo uses:

- simulated enrichment with fictional companies, people, and buying signals
- deterministic lead scoring and routing
- explicit deterministic research tools and a template-generated outreach draft
- SQLite persistence on your own machine
- mock CRM write-back after human approval, recorded locally only

This means a reviewer can exercise the entire workflow without configuring external services, and without anything leaving the machine.

## What SignalRoute does not do

- **It does not send outreach.** There is no email, DM, or sequencing integration. Approving a draft only records a CRM lifecycle update — mocked in the demo, or written to HubSpot in the credentialed API build.
- **It is not CASL-compliant outreach software.** Real commercial messages in Canada require consent, sender identification, and a working unsubscribe mechanism, plus suppression handling. None of that is implemented, because nothing is sent. Do not bolt a sender onto the drafts without building those safeguards first.
- **It does not enrich from a real provider.** Employee counts, funding stages, industries, and buying signals are simulated from the company name and domain. There is no Clay, Apollo, or scraping integration.
- **It has no authentication.** The demo and API bind to loopback by default for that reason. Do not expose a credentialed API build to a network without adding authentication first.
- **Demo metrics are not results.** Pipeline figures are fixed estimates by priority tier, and eval accuracy measures the deterministic rules against six fictional personas.

## Optional live integrations

### HubSpot

Set:

```env
HUBSPOT_ACCESS_TOKEN=...
HUBSPOT_CLIENT_SECRET=...
```

When HubSpot credentials are supplied to the API build, the optional adapter can accept a HubSpot CRM webhook, retrieve contact properties from the webhook `objectId`, search for the contact by email after human approval, and update that contact's lifecycle stage. Set `HUBSPOT_CLIENT_SECRET` as well so webhook signatures are verified; without it, anyone who can reach the API can inject leads. The standalone demo ignores these settings and never contacts HubSpot.

### OpenAI

Set:

```env
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5-mini
```

The OpenAI provider uses explicit function tools for company context, buying signals, and deterministic scoring. The model drafts the account brief and outreach; scoring and routing remain deterministic, and the draft still requires human approval. When a key is configured, the lead's first name, title, company, simulated enrichment, and tool results are sent to OpenAI. Without a key, the API build uses the same deterministic template draft as the demo. The standalone demo ignores this setting.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Demo/integration mode, persistence, and sending status (always `disabled`) |
| GET | `/api/leads` | Revenue queue |
| GET | `/api/metrics` | GTM demo metrics |
| GET | `/api/evals` | Qualification eval results |
| POST | `/api/leads/:id/process` | Enrich, score, research, route |
| PATCH | `/api/leads/:id/outreach` | Human-edit suggested outreach |
| POST | `/api/leads/:id/approve` | Approve draft and sync CRM (mock in demo); sends nothing |
| POST | `/api/leads/:id/reject` | Reject draft without CRM sync |
| POST | `/api/webhooks/hubspot` | Accept inbound CRM event (simulated in the standalone demo) |
| POST | `/api/demo/reset` | Restore demo data |

## Architecture

The business workflow keeps external integration boundaries isolated:

```text
Enrichment layer  → simulated in demo and API build (no vendor adapter implemented)
AiProvider        → deterministic template / optional OpenAI (API build only)
CRM adapter       → mock / optional HubSpot (API build only)
Sending           → none, in any mode
Persistence       → SQLite
```

That separation is the point of the project: external GTM vendors can change without rewriting qualification and routing behaviour.

## Evaluation

The project includes representative lead personas with expected priority tiers. The same scoring pipeline used by the application is run against the eval set and exposed in the UI.

This is intentionally small, but it demonstrates a core GTM engineering habit: **build a system, measure it, and keep the automation inspectable.**

## Verify it

```bash
npm run demo:test   # standalone end-to-end checks, zero dependencies
npm ci
npm run build       # core, API, and React web workspaces
npm test            # core unit tests
npm run eval        # qualification eval set
```

## Tech

React · TypeScript · Vite · Node.js · Express · SQLite · OpenAI-ready function tools · HubSpot-ready CRM adapter · Vitest · Docker

## Scope

SignalRoute is a portfolio prototype, not a claim of production RevOps tenure or paid-vendor experience. Enrichment data is simulated in every mode, outreach is draft-only, and the no-key demo uses mock CRM sync. Optional OpenAI and HubSpot adapter code is isolated in the API build so credentials can be added without changing core GTM logic. Seed leads are fictional people at fictional companies.
