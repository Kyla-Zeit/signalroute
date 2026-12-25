import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type Audit = { at: string; step: string; detail: string; ok: boolean };
type ToolTrace = { at: string; tool: string; resultSummary: string };
type Lead = {
  id: string; firstName: string; lastName: string; email: string; title: string; company: string; domain: string;
  country: string; source: string; employeeCount?: number; industry?: string; signals?: string[]; score?: number;
  priority?: "low" | "medium" | "high"; route?: string; accountSummary?: string; outreach?: string; status: string;
  approvalStatus?: string; estimatedDealValue?: number; lifecycleStage?: string; agentTrace?: ToolTrace[]; audit: Audit[];
};
type Metrics = {
  totalLeads: number; processed: number; highPriority: number; awaitingApproval: number; approved: number;
  rejected: number; synced: number; qualificationRate: number; approvalRate: number; estimatedQualifiedPipeline: number;
};
type Health = { aiMode?: string; hubspotMode?: string; persistence?: string; sending?: string };
type Evals = { accuracy: number; results: Array<{ id: string; label: string; expected: string; actual: string; score: number; pass: boolean }> };

const API = import.meta.env.VITE_API_URL || "http://localhost:8787";
const money = (n: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n || 0);

async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: options.method ?? "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data as T;
}

function statusLabel(lead: Lead): string {
  if (lead.approvalStatus === "pending") return "REVIEW";
  if (lead.approvalStatus === "approved") return "APPROVED";
  if (lead.approvalStatus === "rejected") return "REJECTED";
  return (lead.priority || lead.status || "new").toUpperCase();
}

function App() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [view, setView] = useState<"queue" | "evals">("queue");
  const [evals, setEvals] = useState<Evals | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [resetArmed, setResetArmed] = useState(false);

  const load = useCallback(async () => {
    const [nextLeads, nextHealth, nextMetrics] = await Promise.all([
      api<Lead[]>("/api/leads"), api<Health>("/api/health"), api<Metrics>("/api/metrics")
    ]);
    setLeads(nextLeads);
    setHealth(nextHealth);
    setMetrics(nextMetrics);
    setSelected(current => (nextLeads.some(lead => lead.id === current) ? current : nextLeads[0]?.id ?? ""));
  }, []);

  useEffect(() => {
    load().catch(err => setError(`Could not load the demo: ${err.message} Check that the SignalRoute API is running, then refresh.`));
  }, [load]);

  const current = useMemo(() => leads.find(lead => lead.id === selected) ?? leads[0], [leads, selected]);
  const liveCrm = health?.hubspotMode === "live";
  const liveAi = health?.aiMode === "openai-tools";

  const act = async (label: string, work: () => Promise<void>, doneMessage: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      await load();
      setNotice(doneMessage);
    } catch (err) {
      setError(`${label} failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setBusy(false);
    }
  };

  const inject = () => act("Simulating a webhook", async () => {
    const data = await api<{ leadId: string }>("/api/webhooks/hubspot", {
      method: "POST",
      body: { firstName: "Alex", lastName: "Morgan", email: "alex@signalgrid.ai", title: "Head of Revenue", company: "SignalGrid AI", domain: "signalgrid.ai", country: "Canada" }
    });
    setSelected(data.leadId);
  }, liveCrm ? "Inbound lead added." : "Simulated inbound lead added. HubSpot was not contacted.");

  const reset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      setNotice("Resetting restores the three fictional demo leads. Activate Confirm reset to continue.");
      window.setTimeout(() => setResetArmed(false), 5000);
      return;
    }
    setResetArmed(false);
    setEditing(false);
    void act("Resetting the demo", async () => {
      setSelected("");
      await api("/api/demo/reset", { method: "POST" });
    }, "Demo reset to the three fictional seed leads.");
  };

  const loadEvals = async () => {
    setView("evals");
    try {
      setEvals(await api<Evals>("/api/evals"));
    } catch (err) {
      setError(`Evaluations failed to load: ${err instanceof Error ? err.message : "Unknown error"}`);
    }
  };

  const decided = current && ["approved", "rejected"].includes(current.approvalStatus ?? "");

  return (
    <div className="shell">
      <a className="skipLink" href="#main">Skip to main content</a>
      <header>
        <div>
          <div className="eyebrow">GTM OPERATIONS PROTOTYPE</div>
          <h1>SignalRoute <span>v2</span></h1>
          <p>Turn inbound CRM events into researched, qualified, and human-reviewed revenue actions.</p>
        </div>
        <div className="mode" role="status">
          {health
            ? `● ${liveAi ? "OpenAI research" : "Deterministic demo"} · ${liveCrm ? "Live HubSpot" : "Mock CRM"} · ${health.persistence ?? "SQLite"} · Sending disabled`
            : "● connecting…"}
        </div>
      </header>

      <p className="demoBanner">
        <strong>{liveCrm || liveAi ? "Connected mode." : "Demo mode."}</strong>{" "}
        Enrichment is simulated, outreach is a {liveAi ? "model-generated" : "template-generated"} draft, and CRM sync is{" "}
        {liveCrm ? "written back to HubSpot only after human approval" : "mocked locally"}.
        <strong> Nothing is emailed or sent anywhere.</strong>{" "}
        Real outreach would require consent, sender identification, and an unsubscribe mechanism under CASL — none of that is implemented here.
      </p>

      <nav className="tabs" role="tablist" aria-label="SignalRoute views">
        <button type="button" role="tab" aria-selected={view === "queue"} className={view === "queue" ? "tab active" : "tab"} onClick={() => setView("queue")}>Revenue Queue</button>
        <button type="button" role="tab" aria-selected={view === "evals"} className={view === "evals" ? "tab active" : "tab"} onClick={loadEvals}>Evaluations</button>
      </nav>

      <p className={error ? "status error" : "status"} role="status" aria-live="polite">{error || notice}</p>

      <main id="main">
        {view === "queue" ? (
          <section role="tabpanel" aria-label="Revenue queue">
            <section className="stats" aria-label="Demo metrics">
              <Stat label="Leads" value={metrics?.totalLeads ?? 0} />
              <Stat label="Qualified" value={`${metrics?.qualificationRate ?? 0}%`} />
              <Stat label="Awaiting approval" value={metrics?.awaitingApproval ?? 0} />
              <Stat label="Estimated demo pipeline" value={money(metrics?.estimatedQualifiedPipeline ?? 0)} />
            </section>
            <div className="toolbar">
              <button type="button" className="primary" disabled={busy} onClick={inject}>Simulate inbound webhook</button>
              <button type="button" disabled={busy} onClick={reset}>{resetArmed ? "Confirm reset?" : "Reset demo"}</button>
              <span>SQLite · human-in-the-loop · auditable · sending disabled</span>
            </div>
            <div className="queueLayout">
              <section className="panel list" aria-labelledby="queueHeading">
                <div className="panelTitle"><h2 id="queueHeading">Revenue queue</h2></div>
                {leads.length ? leads.map(lead => (
                  <button
                    type="button"
                    key={lead.id}
                    className={`leadRow ${current?.id === lead.id ? "active" : ""}`}
                    aria-pressed={current?.id === lead.id}
                    aria-label={`${lead.firstName} ${lead.lastName}, ${lead.title} at ${lead.company}, status ${statusLabel(lead).toLowerCase()}`}
                    onClick={() => { setSelected(lead.id); setEditing(false); }}
                  >
                    <span className="avatar" aria-hidden="true">{lead.firstName[0]}{lead.lastName[0]}</span>
                    <span className="leadText"><strong>{lead.firstName} {lead.lastName}</strong><small>{lead.title} · {lead.company}</small></span>
                    <span className={`pill ${lead.priority || lead.approvalStatus || "new"}`}>{statusLabel(lead)}</span>
                  </button>
                )) : <p className="empty queueEmpty">No leads yet. Simulate an inbound webhook, or reset the demo.</p>}
              </section>

              <section className="panel detail" aria-label="Lead detail">
                {current ? (
                  <>
                    <div className="detailHead">
                      <div>
                        <div className="eyebrow">{current.source}</div>
                        <h2>{current.company}</h2>
                        <p>{current.firstName} {current.lastName} · {current.title} · {current.country}</p>
                      </div>
                      <button
                        type="button"
                        className="primary"
                        disabled={busy || Boolean(decided)}
                        onClick={() => act("Processing", async () => { await api(`/api/leads/${current.id}/process`, { method: "POST" }); },
                          `${current.company} processed. Review the outreach draft before approving; nothing has been sent.`)}
                      >
                        {decided ? "Decision recorded" : current.score !== undefined ? "Re-run analysis" : "Process lead"}
                      </button>
                    </div>

                    {current.approvalStatus === "pending" && (
                      <div className="approvalBar">
                        <div>
                          <strong>Human review required</strong>
                          <small>{liveCrm
                            ? "Approving writes the lifecycle stage back to HubSpot. No message is sent."
                            : "Approving records a mock CRM lifecycle update only. No message is sent."}</small>
                        </div>
                        <div className="approvalActions">
                          <button type="button" disabled={busy} onClick={() => act("Rejection", async () => { await api(`/api/leads/${current.id}/reject`, { method: "POST" }); },
                            "Draft rejected. No CRM sync, and no message was sent.")}>Reject draft</button>
                          <button type="button" className="success" disabled={busy} onClick={() => act("Approval", async () => { await api(`/api/leads/${current.id}/approve`, { method: "POST" }); },
                            liveCrm ? "Approved and written back to HubSpot. No message was sent." : "Approved. Mock CRM sync recorded locally; no message was sent.")}>
                            {liveCrm ? "Approve & sync CRM" : "Approve (mock sync)"}
                          </button>
                        </div>
                      </div>
                    )}
                    {current.approvalStatus === "approved" && (
                      <div className="approvalBar approved">
                        <strong>✓ Approved — {liveCrm ? "CRM write-back attempted" : "mock CRM sync recorded"}</strong>
                        <small>Demo lifecycle: {current.lifecycleStage || "lead"}. No message was sent. See the audit trail for the sync result.</small>
                      </div>
                    )}
                    {current.approvalStatus === "rejected" && (
                      <div className="approvalBar rejected">
                        <strong>Draft rejected</strong>
                        <small>No CRM sync was performed, and no message was sent.</small>
                      </div>
                    )}

                    <div className="metrics">
                      <Metric label="Lead score" value={current.score !== undefined ? `${current.score}/100` : "—"} />
                      <Metric label="Priority" value={current.priority || "Awaiting score"} />
                      <Metric label="Route" value={current.route || "Awaiting score"} />
                      <Metric label="Estimated demo value" value={current.estimatedDealValue ? money(current.estimatedDealValue) : "—"} />
                    </div>

                    <div className="split">
                      <Card title="Simulated buying signals">
                        {current.signals?.length
                          ? <ul>{current.signals.map(signal => <li key={signal}>{signal}</li>)}</ul>
                          : <Empty text="Run the workflow to simulate enrichment for this account." />}
                      </Card>
                      <Card title={liveAi ? "Account brief (simulated enrichment)" : "Account brief (simulated data)"}>
                        {current.accountSummary
                          ? <p>{current.accountSummary}</p>
                          : <Empty text="A brief will be generated from the simulated enrichment and deterministic score." />}
                      </Card>
                    </div>

                    <article>
                      <div className="cardTitle">
                        <h3>Outreach draft (not sent)</h3>
                        {current.outreach && current.approvalStatus === "pending" && !editing && (
                          <button type="button" className="smallBtn" disabled={busy} onClick={() => { setDraft(current.outreach ?? ""); setEditing(true); }}>Edit draft</button>
                        )}
                      </div>
                      {editing ? (
                        <>
                          <label className="editorLabel" htmlFor="outreachEditor">Edit the draft before approval. SignalRoute never sends it.</label>
                          <textarea id="outreachEditor" rows={6} maxLength={4000} value={draft} onChange={event => setDraft(event.target.value)} />
                          <div className="editorActions">
                            <button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
                            <button
                              type="button"
                              className="primary"
                              disabled={busy || !draft.trim()}
                              onClick={() => {
                                setEditing(false);
                                void act("Saving the draft", async () => {
                                  await api(`/api/leads/${current.id}/outreach`, { method: "PATCH", body: { outreach: draft.trim() } });
                                }, "Draft saved. It still has not been sent.");
                              }}
                            >
                              Save draft
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="outreach">{current.outreach || "No draft yet. Process the lead to generate a draft."}</div>
                          {current.outreach && (
                            <p className="draftNote">
                              {liveAi ? "Model-generated" : "Template-generated"} from simulated signals. Before any real-world use, a sender
                              would need consent, sender identification, and an unsubscribe mechanism.
                            </p>
                          )}
                        </>
                      )}
                    </article>

                    <div className="split">
                      <Card title="Research tool trace">
                        {current.agentTrace?.length
                          ? current.agentTrace.map((trace, index) => (
                            <div className="tool event" key={index}>
                              <span aria-hidden="true">↳</span>
                              <div><strong>{trace.tool}</strong><p>{trace.resultSummary}</p></div>
                            </div>
                          ))
                          : <Empty text="Tool results appear after research runs." />}
                      </Card>
                      <Card title="Audit trail">
                        {current.audit.length
                          ? current.audit.map((event, index) => (
                            <div className="event" key={index}>
                              <span aria-hidden="true">{event.ok ? "✓" : "!"}</span>
                              <div><strong>{event.step}</strong><p>{event.detail}</p></div>
                            </div>
                          ))
                          : <Empty text="Every automated action is logged here." />}
                      </Card>
                    </div>
                  </>
                ) : <Empty text="No leads loaded. Simulate an inbound webhook, or reset the demo." />}
              </section>
            </div>
          </section>
        ) : (
          <section role="tabpanel" aria-label="Qualification evaluations">
            <div className="heroPanel">
              <div>
                <div className="eyebrow">QUALIFICATION EVALS</div>
                <h2>Does the routing logic behave as expected?</h2>
                <p>Representative fictional lead personas are processed through the same deterministic scoring pipeline used by the demo.</p>
              </div>
              <div className="accuracy"><span>Accuracy</span><strong>{evals ? `${evals.accuracy}%` : "—"}</strong></div>
            </div>
            <div className="evalTable" role="table" aria-label="Qualification evaluation results">
              <div className="evalRow head" role="row">
                <span role="columnheader">Scenario</span><span role="columnheader">Expected</span>
                <span role="columnheader">Actual</span><span role="columnheader">Result</span>
              </div>
              {evals?.results.map(result => (
                <div className="evalRow" role="row" key={result.id}>
                  <span role="cell"><strong>{result.label}</strong><small>score {result.score}/100</small></span>
                  <span role="cell">{result.expected}</span>
                  <span role="cell">{result.actual}</span>
                  <span role="cell" className={result.pass ? "pass" : "fail"}>{result.pass ? "PASS ✓" : "FAIL"}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer>Portfolio prototype · simulated CRM event → simulated enrichment → deterministic scoring → outreach draft → human approval → {liveCrm ? "HubSpot write-back" : "mock CRM sync"} · no message is ever sent</footer>
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div><span>{label}</span><strong>{value}</strong></div>
);
const Metric = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div><span>{label}</span><strong>{value}</strong></div>
);
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <article><h3>{title}</h3>{children}</article>
);
const Empty = ({ text }: { text: string }) => <p className="empty">{text}</p>;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);
