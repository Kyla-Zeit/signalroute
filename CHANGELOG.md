# Changelog

## Unreleased

- Made demo honesty explicit in-product: simulated enrichment, template outreach draft, mock CRM sync, and a banner stating nothing is sent.
- Renamed “AI account brief” and “Approve & sync” in demo mode to accurate labels, and replaced the `prompt()` draft editor with an inline editor.
- Added decision-state guards: approve, reject, edit, and re-process are refused after a decision or before review.
- Fixed target-geography scoring so countries such as Australia no longer match via the substring “us”.
- Hardened the standalone server: loopback binding by default, no wildcard CORS, body-size limits, clean JSON errors, security headers, and path-traversal checks.
- Hardened the API build: loopback binding, localhost-only CORS by default, and health reporting that sending is disabled.
- Documented what SignalRoute does not do, including sending, CASL safeguards, real enrichment, and authentication.

## 0.2.0

- Added SQLite persistence.
- Added human edit / approve / reject gate before CRM synchronization.
- Added GTM metrics endpoint and dashboard metrics.
- Added visible qualification evaluation dashboard.
- Added explicit agent tool trace.
- Added optional OpenAI function-tool workflow.
- Expanded HubSpot adapter to retrieve webhook contact properties and update approved lifecycle stage.
- Added optional webhook signature validation.
- Added Docker and Render deployment configuration.
- Expanded interview and deployment documentation.
