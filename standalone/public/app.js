const q = s => document.querySelector(s);
const qa = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n || 0);

let leads = [], selected = "", metrics = {}, health = {}, busy = false, editing = false;

function announce(message, isError = false) {
  const status = q("#status");
  status.textContent = message;
  status.classList.toggle("error", isError);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: options.body ? { "content-type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

async function load() {
  const [nextLeads, nextMetrics, nextHealth] = await Promise.all([
    api("/api/leads"), api("/api/metrics"), api("/api/health")
  ]);
  leads = nextLeads; metrics = nextMetrics; health = nextHealth;
  if (!leads.some(l => l.id === selected)) selected = leads[0]?.id ?? "";
  render();
}

async function act(label, work, doneMessage) {
  if (busy) return;
  busy = true;
  render();
  try {
    await work();
    await load();
    if (doneMessage) announce(doneMessage);
  } catch (error) {
    announce(`${label} failed: ${error.message}`, true);
    render();
  } finally {
    busy = false;
    render();
  }
}

function statusLabel(l) {
  if (l.approvalStatus === "pending") return "REVIEW";
  if (l.approvalStatus === "approved") return "APPROVED";
  if (l.approvalStatus === "rejected") return "REJECTED";
  return (l.priority || l.status || "new").toUpperCase();
}
function initials(l) {
  return `${(l.firstName || "?")[0]}${(l.lastName || "")[0] ?? ""}`.toUpperCase();
}

function render() {
  q("#mode").textContent = health.ok
    ? "● Deterministic demo · Mock CRM · SQLite · Sending disabled"
    : "● connecting…";
  q("#leadCount").textContent = metrics.totalLeads ?? 0;
  q("#qualificationRate").textContent = `${metrics.qualificationRate ?? 0}%`;
  q("#awaitingCount").textContent = metrics.awaitingApproval ?? 0;
  q("#pipelineValue").textContent = money(metrics.estimatedQualifiedPipeline ?? 0);
  q("#webhook").disabled = busy;
  q("#reset").disabled = busy;

  q("#leads").innerHTML = leads.length ? leads.map(l => `
    <button type="button" class="leadRow ${l.id === selected ? "active" : ""}" data-id="${esc(l.id)}"
      aria-pressed="${l.id === selected}" aria-label="${esc(l.firstName)} ${esc(l.lastName)}, ${esc(l.title)} at ${esc(l.company)}, status ${esc(statusLabel(l).toLowerCase())}">
      <span class="avatar" aria-hidden="true">${esc(initials(l))}</span>
      <span class="leadText"><strong>${esc(l.firstName)} ${esc(l.lastName)}</strong><small>${esc(l.title)} · ${esc(l.company)}</small></span>
      <span class="pill ${esc(l.priority || l.approvalStatus || "new")}">${esc(statusLabel(l))}</span>
    </button>`).join("")
    : '<p class="empty queueEmpty">No leads yet. Simulate an inbound webhook, or reset the demo.</p>';

  qa(".leadRow").forEach(b => b.onclick = () => { selected = b.dataset.id; editing = false; render(); });
  const l = leads.find(x => x.id === selected) || leads[0];
  if (!l) {
    q("#detail").innerHTML = '<p class="empty">Select a lead to review it here.</p>';
    return;
  }

  const decided = ["approved", "rejected"].includes(l.approvalStatus);
  const approval = l.approvalStatus === "pending" ? `
    <div class="approvalBar">
      <div><strong>Human review required</strong><small>Approving records a mock CRM lifecycle update only. No message is sent.</small></div>
      <div class="approvalActions">
        <button type="button" id="reject" ${busy ? "disabled" : ""}>Reject draft</button>
        <button type="button" id="approve" class="success" ${busy ? "disabled" : ""}>Approve (mock sync)</button>
      </div>
    </div>` :
    l.approvalStatus === "approved" ? `<div class="approvalBar approved"><strong>✓ Approved — mock CRM sync recorded</strong><small>Demo lifecycle: ${esc(l.lifecycleStage || "lead")}. No message was sent, and no external system was contacted.</small></div>` :
    l.approvalStatus === "rejected" ? `<div class="approvalBar rejected"><strong>Draft rejected</strong><small>No CRM sync was performed, and no message was sent.</small></div>` : "";

  const outreachCard = editing ? `
      <div class="cardTitle"><h3>Outreach draft (not sent)</h3></div>
      <label class="editorLabel" for="outreachEditor">Edit the draft before approval. SignalRoute never sends it.</label>
      <textarea id="outreachEditor" rows="6" maxlength="4000">${esc(l.outreach || "")}</textarea>
      <div class="editorActions">
        <button type="button" id="cancelOutreach" ${busy ? "disabled" : ""}>Cancel</button>
        <button type="button" id="saveOutreach" class="primary" ${busy ? "disabled" : ""}>Save draft</button>
      </div>` : `
      <div class="cardTitle"><h3>Outreach draft (not sent)</h3>${l.outreach && l.approvalStatus === "pending" ? `<button type="button" id="editOutreach" class="smallBtn" ${busy ? "disabled" : ""}>Edit draft</button>` : ""}</div>
      <div class="outreach">${esc(l.outreach || "No draft yet. Process the lead to generate a template draft.")}</div>
      ${l.outreach ? '<p class="draftNote">Template-generated from simulated signals. Before any real-world use, a sender would need consent, sender identification, and an unsubscribe mechanism.</p>' : ""}`;

  q("#detail").innerHTML = `
    <div class="detailHead">
      <div><div class="eyebrow">${esc(l.source)}</div><h2>${esc(l.company)}</h2><p>${esc(l.firstName)} ${esc(l.lastName)} · ${esc(l.title)} · ${esc(l.country)}</p></div>
      <button type="button" id="process" class="primary" ${busy || decided ? "disabled" : ""}>${decided ? "Decision recorded" : l.score !== undefined ? "Re-run analysis" : "Process lead"}</button>
    </div>
    ${approval}
    <div class="metrics">
      <div><span>Lead score</span><strong>${l.score !== undefined ? l.score + "/100" : "—"}</strong></div>
      <div><span>Priority</span><strong>${esc(l.priority || "Awaiting score")}</strong></div>
      <div><span>Route</span><strong>${esc(l.route || "Awaiting score")}</strong></div>
      <div><span>Estimated demo value</span><strong>${l.estimatedDealValue ? money(l.estimatedDealValue) : "—"}</strong></div>
    </div>
    <div class="split">
      <article><h3>Simulated buying signals</h3>${l.signals ? `<ul>${l.signals.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : '<p class="empty">Run the workflow to simulate enrichment for this account.</p>'}</article>
      <article><h3>Account brief (simulated data)</h3><p>${esc(l.accountSummary || "A template brief will be generated from the simulated enrichment and deterministic score.")}</p></article>
    </div>
    <article>${outreachCard}</article>
    <div class="split">
      <article><h3>Research tool trace</h3><div class="timeline">${l.agentTrace?.length ? l.agentTrace.map(t => `<div class="tool event"><span aria-hidden="true">↳</span><div><strong>${esc(t.tool)}</strong><p>${esc(t.resultSummary)}</p></div></div>`).join("") : '<p class="empty">Tool results appear after research runs.</p>'}</div></article>
      <article><h3>Audit trail</h3><div class="timeline">${l.audit?.length ? l.audit.map(a => `<div class="event"><span aria-hidden="true">${a.ok ? "✓" : "!"}</span><div><strong>${esc(a.step)}</strong><p>${esc(a.detail)}</p></div></div>`).join("") : '<p class="empty">Every automated action is logged here.</p>'}</div></article>
    </div>`;

  const process = q("#process");
  if (process) process.onclick = () => act("Processing", () => api(`/api/leads/${encodeURIComponent(l.id)}/process`, { method: "POST" }),
    `${l.company} processed. Review the outreach draft before approving; nothing has been sent.`);
  const approve = q("#approve");
  if (approve) approve.onclick = () => act("Approval", () => api(`/api/leads/${encodeURIComponent(l.id)}/approve`, { method: "POST" }),
    "Approved. Mock CRM sync recorded locally; no message was sent.");
  const reject = q("#reject");
  if (reject) reject.onclick = () => act("Rejection", () => api(`/api/leads/${encodeURIComponent(l.id)}/reject`, { method: "POST" }),
    "Draft rejected. No CRM sync, and no message was sent.");
  const edit = q("#editOutreach");
  if (edit) edit.onclick = () => { editing = true; render(); q("#outreachEditor")?.focus(); };
  const cancel = q("#cancelOutreach");
  if (cancel) cancel.onclick = () => { editing = false; render(); q("#editOutreach")?.focus(); };
  const save = q("#saveOutreach");
  if (save) save.onclick = () => {
    const next = q("#outreachEditor").value.trim();
    if (!next) { announce("The outreach draft cannot be empty.", true); return; }
    editing = false;
    act("Saving the draft", () => api(`/api/leads/${encodeURIComponent(l.id)}/outreach`, { method: "PATCH", body: { outreach: next } }),
      "Draft saved. It still has not been sent.");
  };
}

async function loadEvals() {
  try {
    const data = await api("/api/evals");
    q("#evalAccuracy").textContent = `${data.accuracy}%`;
    q("#evalTable").innerHTML =
      `<div class="evalRow head" role="row"><span role="columnheader">Scenario</span><span role="columnheader">Expected</span><span role="columnheader">Actual</span><span role="columnheader">Result</span></div>` +
      data.results.map(r => `<div class="evalRow" role="row"><span role="cell"><strong>${esc(r.label)}</strong><small>score ${r.score}/100</small></span><span role="cell">${esc(r.expected)}</span><span role="cell">${esc(r.actual)}</span><span role="cell" class="${r.pass ? "pass" : "fail"}">${r.pass ? "PASS ✓" : "FAIL"}</span></div>`).join("");
  } catch (error) {
    announce(`Evaluations failed to load: ${error.message}`, true);
  }
}

q("#webhook").onclick = () => act("Simulating a webhook", async () => {
  const data = await api("/api/webhooks/hubspot", {
    method: "POST",
    body: { firstName: "Alex", lastName: "Morgan", email: "alex@signalgrid.ai", title: "Head of Revenue", company: "SignalGrid AI", domain: "signalgrid.ai", country: "Canada" }
  });
  selected = data.leadId;
}, "Simulated inbound lead added. HubSpot was not contacted.");

let resetArmed = false, resetTimer;
q("#reset").onclick = event => {
  if (!resetArmed) {
    resetArmed = true;
    event.currentTarget.textContent = "Confirm reset?";
    announce("Resetting restores the three fictional demo leads. Activate Confirm reset to continue.");
    resetTimer = setTimeout(() => { resetArmed = false; q("#reset").textContent = "Reset demo"; }, 5000);
    return;
  }
  clearTimeout(resetTimer);
  resetArmed = false;
  event.currentTarget.textContent = "Reset demo";
  editing = false;
  act("Resetting the demo", async () => { selected = ""; await api("/api/demo/reset", { method: "POST" }); },
    "Demo reset to the three fictional seed leads.");
};

function selectTab(tab, focus = false) {
  qa(".tab").forEach(x => {
    const active = x === tab;
    x.classList.toggle("active", active);
    x.setAttribute("aria-selected", String(active));
    x.tabIndex = active ? 0 : -1;
  });
  ["queue", "evals", "architecture"].forEach(v => q(`#${v}View`).classList.toggle("hidden", v !== tab.dataset.view));
  if (tab.dataset.view === "evals") loadEvals();
  if (focus) tab.focus();
}
qa(".tab").forEach((tab, index, tabs) => {
  tab.onclick = () => selectTab(tab);
  tab.onkeydown = event => {
    let next = null;
    if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
    if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length];
    if (event.key === "Home") next = tabs[0];
    if (event.key === "End") next = tabs[tabs.length - 1];
    if (next) { event.preventDefault(); selectTab(next, true); }
  };
});

load().catch(error => {
  q("#mode").textContent = "● demo API unavailable";
  announce(`Could not load the demo: ${error.message} Check that the SignalRoute server is running, then refresh.`, true);
});
