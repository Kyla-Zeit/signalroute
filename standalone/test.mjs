import assert from "node:assert/strict";

process.env.SIGNALROUTE_DB = ":memory:";
const { server } = await import("./server.mjs");

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
const post = path => fetch(`${base}${path}`, { method: "POST" });
const patchJson = (path, body) => fetch(`${base}${path}`, {
  method: "PATCH",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body)
});

try {
  let r = await fetch(`${base}/api/health`);
  let health = await r.json();
  assert.equal(r.status, 200);
  assert.equal(health.ok, true);
  assert.equal(health.demo, true);
  assert.equal(health.sending, "disabled");
  assert.equal(health.outreach, "draft-only");
  assert.equal(health.crmMode, "mock");
  assert.equal(health.persistence, "SQLite");
  assert.equal(r.headers.get("access-control-allow-origin"), null);

  r = await fetch(`${base}/api/leads`);
  let leads = await r.json();
  assert.equal(leads.length, 3);
  assert.ok(leads.every(lead => /simulated|demo seed/i.test(lead.source)));

  // Decisions and edits are refused before human review begins.
  r = await post("/api/leads/lead_002/approve");
  assert.equal(r.status, 409);
  r = await patchJson("/api/leads/lead_002/outreach", { outreach: "Too soon" });
  assert.equal(r.status, 409);

  r = await post("/api/leads/lead_001/process");
  let lead = await r.json();
  assert.equal(lead.priority, "high");
  assert.equal(lead.route, "Enterprise / North America");
  assert.equal(lead.status, "awaiting_approval");
  assert.equal(lead.approvalStatus, "pending");
  assert.equal(lead.agentTrace.length, 3);
  assert.match(lead.outreach, /buying signal at Northstar Cloud/);
  assert.ok(lead.audit.some(event => /Nothing was sent/.test(event.detail)));

  r = await patchJson("/api/leads/lead_001/outreach", { outreach: "Human-edited draft" });
  lead = await r.json();
  assert.equal(lead.outreach, "Human-edited draft");

  r = await post("/api/leads/lead_001/approve");
  lead = await r.json();
  assert.equal(lead.status, "synced");
  assert.equal(lead.approvalStatus, "approved");
  assert.equal(lead.lifecycleStage, "salesqualifiedlead");
  assert.ok(lead.audit.some(event => /No external system was contacted/.test(event.detail)));

  // A recorded decision is final until the demo is reset.
  r = await post("/api/leads/lead_001/approve");
  assert.equal(r.status, 409);
  r = await post("/api/leads/lead_001/reject");
  assert.equal(r.status, 409);
  r = await patchJson("/api/leads/lead_001/outreach", { outreach: "Too late" });
  assert.equal(r.status, 409);
  r = await post("/api/leads/lead_001/process");
  assert.equal(r.status, 409);

  r = await fetch(`${base}/api/metrics`);
  const metrics = await r.json();
  assert.equal(metrics.approved, 1);
  assert.equal(metrics.synced, 1);

  r = await fetch(`${base}/api/evals`);
  const evals = await r.json();
  assert.equal(evals.cases, 6);
  assert.equal(evals.accuracy, 100);

  r = await fetch(`${base}/api/webhooks/hubspot`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ firstName: "Alex", lastName: "Morgan", email: "alex@signalgrid.ai", title: "Head of Revenue", company: "SignalGrid AI", domain: "signalgrid.ai", country: "Canada" })
  });
  assert.equal(r.status, 202);
  assert.equal((await r.json()).simulated, true);

  r = await fetch(`${base}/api/leads`);
  leads = await r.json();
  assert.equal(leads.length, 4);
  assert.equal(leads[0].id, "lead_001");
  assert.equal(leads.at(-1).source, "Simulated webhook");

  // Australia must not match the target-geography rule via the substring "us".
  r = await fetch(`${base}/api/webhooks/hubspot`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ firstName: "Sam", lastName: "Reid", email: "sam@harbourcloud.au", title: "VP Sales", company: "Harbour Cloud", domain: "harbourcloud.au", country: "Australia" })
  });
  const { leadId } = await r.json();
  r = await post(`/api/leads/${leadId}/process`);
  lead = await r.json();
  assert.ok(!lead.researchRationale.includes("Target geography"));

  // Malformed input fails cleanly instead of crashing the server.
  r = await fetch(`${base}/api/webhooks/hubspot`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{not json"
  });
  assert.equal(r.status, 400);
  r = await fetch(`${base}/api/webhooks/hubspot`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "not-an-email" })
  });
  assert.equal(r.status, 400);
  r = await fetch(`${base}/api/does-not-exist`);
  assert.equal(r.status, 404);
  r = await fetch(`${base}/..%2fserver.mjs`);
  assert.equal(r.status, 404);
  r = await fetch(`${base}/api/health`);
  assert.equal(r.status, 200);

  console.log([
    "✓ health reports demo mode, mock CRM, and sending disabled",
    "✓ SQLite persistence with fictional seed leads",
    "✓ simulated enrichment, deterministic scoring, and routing",
    "✓ research tool trace and draft-only outreach",
    "✓ human edit, approval, and rejection gates",
    "✓ recorded decisions cannot be replayed or edited",
    "✓ mock CRM sync only after approval, with no external contact",
    "✓ GTM metrics endpoint with estimated demo pipeline",
    "✓ qualification evals: 6/6",
    "✓ simulated webhook intake, labelled as simulated",
    "✓ Australia does not match target geography",
    "✓ malformed JSON, invalid email, unknown routes, and traversal fail cleanly",
    "",
    "12/12 SignalRoute standalone checks passed"
  ].join("\n"));
} finally {
  await new Promise(resolve => server.close(resolve));
}
