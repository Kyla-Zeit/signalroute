const q=s=>document.querySelector(s);
const qa=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>new Intl.NumberFormat("en-CA",{style:"currency",currency:"CAD",maximumFractionDigits:0}).format(n||0);

let leads=[], selected="", metrics={}, health={};

async function load(){
  const [lr,mr,hr]=await Promise.all([fetch("/api/leads"),fetch("/api/metrics"),fetch("/api/health")]);
  leads=await lr.json(); metrics=await mr.json(); health=await hr.json();
  if(!selected&&leads[0])selected=leads[0].id;
  render();
}
function statusLabel(l){
  if(l.approvalStatus==="pending")return "REVIEW";
  if(l.approvalStatus==="approved")return "APPROVED";
  if(l.approvalStatus==="rejected")return "REJECTED";
  return (l.priority||l.status).toUpperCase();
}
function render(){
  q("#mode").textContent=`● ${health.aiMode} · ${health.hubspotMode} CRM · ${health.persistence}`;
  q("#leadCount").textContent=metrics.totalLeads??0;
  q("#qualificationRate").textContent=`${metrics.qualificationRate??0}%`;
  q("#awaitingCount").textContent=metrics.awaitingApproval??0;
  q("#pipelineValue").textContent=money(metrics.estimatedQualifiedPipeline??0);

  q("#leads").innerHTML=leads.map(l=>`
    <button class="leadRow ${l.id===selected?"active":""}" data-id="${esc(l.id)}">
      <div class="avatar">${esc(l.firstName[0])}${esc(l.lastName[0])}</div>
      <div><strong>${esc(l.firstName)} ${esc(l.lastName)}</strong><small>${esc(l.title)} · ${esc(l.company)}</small></div>
      <span class="pill ${esc(l.priority||l.approvalStatus||"new")}">${esc(statusLabel(l))}</span>
    </button>`).join("");

  qa(".leadRow").forEach(b=>b.onclick=()=>{selected=b.dataset.id;render()});
  const l=leads.find(x=>x.id===selected)||leads[0];
  if(!l)return;

  const approval=l.approvalStatus==="pending"?`
    <div class="approvalBar">
      <div><strong>Human review required</strong><small>CRM sync is blocked until this outreach is approved.</small></div>
      <div class="approvalActions"><button id="reject">Reject</button><button id="approve" class="success">Approve & sync</button></div>
    </div>`:
    l.approvalStatus==="approved"?`<div class="approvalBar approved"><strong>✓ Approved and synchronized</strong><small>Demo lifecycle: ${esc(l.lifecycleStage||"lead")}</small></div>`:
    l.approvalStatus==="rejected"?`<div class="approvalBar rejected"><strong>Rejected</strong><small>No CRM sync performed.</small></div>`:"";

  q("#detail").innerHTML=`
    <div class="detailHead">
      <div><div class="eyebrow">${esc(l.source)}</div><h2>${esc(l.company)}</h2><p>${esc(l.firstName)} ${esc(l.lastName)} · ${esc(l.title)} · ${esc(l.country)}</p></div>
      <button id="process" class="primary">${l.score!==undefined?"Re-run analysis":"Process lead"}</button>
    </div>
    ${approval}
    <div class="metrics">
      <div><span>Lead score</span><strong>${l.score!==undefined?l.score+"/100":"—"}</strong></div>
      <div><span>Priority</span><strong>${esc(l.priority||"Awaiting score")}</strong></div>
      <div><span>Route</span><strong>${esc(l.route||"Awaiting score")}</strong></div>
      <div><span>Demo value</span><strong>${l.estimatedDealValue?money(l.estimatedDealValue):"—"}</strong></div>
    </div>
    <div class="split">
      <article><h3>Buying signals</h3>${l.signals?`<ul>${l.signals.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:'<p class="empty">Run the workflow to enrich this account.</p>'}</article>
      <article><h3>AI account brief</h3><p>${esc(l.accountSummary||"Research will be grounded in explicit account tools.")}</p></article>
    </div>
    <article>
      <div class="cardTitle"><h3>Personalized outreach</h3>${l.outreach&&l.approvalStatus==="pending"?'<button id="editOutreach" class="smallBtn">Edit</button>':""}</div>
      <div class="outreach">${esc(l.outreach||"No generated message yet.")}</div>
    </article>
    <div class="split">
      <article><h3>Agent tool trace</h3><div class="timeline">${l.agentTrace?.length?l.agentTrace.map(t=>`<div class="tool event"><span>↳</span><div><strong>${esc(t.tool)}</strong><p>${esc(t.resultSummary)}</p></div></div>`).join(""):'<p class="empty">Tool calls appear after research runs.</p>'}</div></article>
      <article><h3>Audit trail</h3><div class="timeline">${l.audit.length?l.audit.map(a=>`<div class="event"><span>${a.ok?"✓":"!"}</span><div><strong>${esc(a.step)}</strong><p>${esc(a.detail)}</p></div></div>`).join(""):'<p class="empty">Every automated action is logged here.</p>'}</div></article>
    </div>`;

  q("#process").onclick=async()=>{q("#process").textContent="Running…";await fetch(`/api/leads/${l.id}/process`,{method:"POST"});await load()};
  const approve=q("#approve"); if(approve)approve.onclick=async()=>{approve.textContent="Syncing…";await fetch(`/api/leads/${l.id}/approve`,{method:"POST"});await load()};
  const reject=q("#reject"); if(reject)reject.onclick=async()=>{await fetch(`/api/leads/${l.id}/reject`,{method:"POST"});await load()};
  const edit=q("#editOutreach"); if(edit)edit.onclick=async()=>{
    const next=prompt("Edit the outreach before approval:",l.outreach);
    if(next&&next.trim()){await fetch(`/api/leads/${l.id}/outreach`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({outreach:next})});await load()}
  };
}
async function loadEvals(){
  const data=await fetch("/api/evals").then(r=>r.json());
  q("#evalAccuracy").textContent=`${data.accuracy}%`;
  q("#evalTable").innerHTML=`<div class="evalRow head"><span>Scenario</span><span>Expected</span><span>Actual</span><span>Result</span></div>`+
    data.results.map(r=>`<div class="evalRow"><span><strong>${esc(r.label)}</strong><small>score ${r.score}/100</small></span><span>${esc(r.expected)}</span><span>${esc(r.actual)}</span><span class="${r.pass?"pass":"fail"}">${r.pass?"PASS ✓":"FAIL"}</span></div>`).join("");
}
q("#webhook").onclick=async()=>{
  const r=await fetch("/api/webhooks/hubspot",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({firstName:"Alex",lastName:"Morgan",email:"alex@signalgrid.ai",title:"Head of Revenue",company:"SignalGrid AI",domain:"signalgrid.ai",country:"Canada"})});
  selected=(await r.json()).leadId; await load();
};
q("#reset").onclick=async()=>{await fetch("/api/demo/reset",{method:"POST"});selected="";await load()};
qa(".tab").forEach(tab=>tab.onclick=()=>{
  qa(".tab").forEach(x=>x.classList.remove("active"));tab.classList.add("active");
  ["queue","evals","architecture"].forEach(v=>q(`#${v}View`).classList.toggle("hidden",v!==tab.dataset.view));
  if(tab.dataset.view==="evals")loadEvals();
});
load();
