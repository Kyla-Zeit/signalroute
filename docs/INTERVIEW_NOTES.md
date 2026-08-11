# SignalRoute interview notes

## 30-second explanation

SignalRoute is an AI-assisted GTM automation prototype. A CRM event creates a lead, the workflow enriches and scores it, an agent researches the account using explicit company/signal/scoring tools, and the system recommends an owner and personalized outreach. A human must approve the outreach before the CRM is updated. Lead state is persisted in SQLite, every action is auditable, and a small eval suite checks that qualification behavior stays predictable.

## What is real in the prototype

- Runnable event-driven API
- SQLite persistence
- deterministic enrichment provider
- deterministic explainable scoring and routing
- explicit agent tool boundary + trace
- human approval/edit/reject workflow
- mock CRM sync in the zero-key demo
- optional HubSpot adapter
- optional OpenAI function-tool provider
- GTM metrics
- qualification eval harness
- responsive operations dashboard
- Docker deployment path

## What is intentionally mocked

The default enrichment provider and CRM write-back are local so a recruiter can clone and run the project without paid vendor accounts. Clay/Apollo are represented by the enrichment provider boundary rather than falsely claimed integrations.

## Production next steps

- idempotency keys for retried webhooks
- queue/dead-letter handling
- OAuth for multi-account HubSpot installs
- normalized relational schema instead of JSON payload storage
- role-based access controls
- encrypted secrets management
- real enrichment adapter
- delivery provider for approved outreach
- conversion attribution tied to CRM deal stages
