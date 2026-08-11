import assert from "node:assert/strict";

process.env.SIGNALROUTE_DB = ":memory:";
const { server } = await import("./server.mjs");

await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const port=server.address().port;
const base=`http://127.0.0.1:${port}`;

try{
  let r=await fetch(`${base}/api/health`);
  let health=await r.json();
  assert.equal(r.status,200);
  assert.equal(health.ok,true);
  assert.equal(health.persistence,"SQLite");

  r=await fetch(`${base}/api/leads`);
  let leads=await r.json();
  assert.equal(leads.length,3);

  r=await fetch(`${base}/api/leads/lead_001/process`,{method:"POST"});
  let lead=await r.json();
  assert.equal(lead.priority,"high");
  assert.equal(lead.route,"Enterprise / North America");
  assert.equal(lead.status,"awaiting_approval");
  assert.equal(lead.approvalStatus,"pending");
  assert.equal(lead.agentTrace.length,3);

  r=await fetch(`${base}/api/leads/lead_001/outreach`,{
    method:"PATCH",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({outreach:"Human-edited message"})
  });
  lead=await r.json();
  assert.equal(lead.outreach,"Human-edited message");

  r=await fetch(`${base}/api/leads/lead_001/approve`,{method:"POST"});
  lead=await r.json();
  assert.equal(lead.status,"synced");
  assert.equal(lead.approvalStatus,"approved");
  assert.equal(lead.lifecycleStage,"salesqualifiedlead");

  r=await fetch(`${base}/api/metrics`);
  const metrics=await r.json();
  assert.equal(metrics.approved,1);
  assert.equal(metrics.synced,1);

  r=await fetch(`${base}/api/evals`);
  const evals=await r.json();
  assert.equal(evals.cases,6);
  assert.equal(evals.accuracy,100);

  r=await fetch(`${base}/api/webhooks/hubspot`,{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({firstName:"Alex",lastName:"Morgan",email:"alex@signalgrid.ai",title:"Head of Revenue",company:"SignalGrid AI",domain:"signalgrid.ai",country:"Canada"})
  });
  assert.equal(r.status,202);

  r=await fetch(`${base}/api/leads`);
  leads=await r.json();
  assert.equal(leads.length,4);
  assert.equal(leads[0].source,"HubSpot webhook");

  console.log([
    "✓ SQLite persistence layer",
    "✓ lead enrichment/scoring/routing",
    "✓ grounded agent tool trace",
    "✓ human edit + approval gate",
    "✓ CRM sync only after approval",
    "✓ GTM metrics endpoint",
    "✓ qualification evals: 6/6",
    "✓ HubSpot-style webhook intake",
    "",
    "8/8 SignalRoute v2 standalone checks passed"
  ].join("\n"));
} finally {
  await new Promise(resolve=>server.close(resolve));
}
