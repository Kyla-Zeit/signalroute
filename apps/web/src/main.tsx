import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type Audit = { at:string; step:string; detail:string; ok:boolean };
type ToolTrace = { at:string; tool:string; resultSummary:string };
type Lead = {
  id:string; firstName:string; lastName:string; email:string; title:string; company:string; domain:string;
  country:string; source:string; employeeCount?:number; industry?:string; signals?:string[]; score?:number;
  priority?:"low"|"medium"|"high"; route?:string; accountSummary?:string; outreach?:string; status:string;
  approvalStatus?:string; estimatedDealValue?:number; lifecycleStage?:string; agentTrace?:ToolTrace[]; audit:Audit[]
};
type Metrics = {
  totalLeads:number; processed:number; highPriority:number; awaitingApproval:number; approved:number; rejected:number;
  synced:number; qualificationRate:number; approvalRate:number; estimatedQualifiedPipeline:number
};
const API = import.meta.env.VITE_API_URL || "http://localhost:8787";
const money=(n:number)=>new Intl.NumberFormat("en-CA",{style:"currency",currency:"CAD",maximumFractionDigits:0}).format(n||0);

function App() {
  const [leads,setLeads]=useState<Lead[]>([]);
  const [metrics,setMetrics]=useState<Metrics|null>(null);
  const [selected,setSelected]=useState("");
  const [busy,setBusy]=useState("");
  const [health,setHealth]=useState<any>(null);
  const [view,setView]=useState<"queue"|"evals">("queue");
  const [evals,setEvals]=useState<any>(null);

  const load=async()=>{
    const [l,h,m]=await Promise.all([
      fetch(`${API}/api/leads`).then(r=>r.json()),
      fetch(`${API}/api/health`).then(r=>r.json()),
      fetch(`${API}/api/metrics`).then(r=>r.json())
    ]);
    setLeads(l);setHealth(h);setMetrics(m);if(!selected&&l[0])setSelected(l[0].id)
  };
  useEffect(()=>{load()},[]);
  const current=useMemo(()=>leads.find(l=>l.id===selected)??leads[0],[leads,selected]);

  const action=async(path:string,method="POST",body?:unknown)=>{
    setBusy(path);
    await fetch(`${API}${path}`,{method,headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
    await load();setBusy("");
  };
  const inject=async()=>{
    const res=await fetch(`${API}/api/webhooks/hubspot`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({firstName:"Alex",lastName:"Morgan",email:"alex@signalgrid.ai",title:"Head of Revenue",company:"SignalGrid AI",domain:"signalgrid.ai",country:"Canada"})});
    const data=await res.json();await load();setSelected(data.leadId)
  };
  const loadEvals=async()=>{setView("evals");setEvals(await fetch(`${API}/api/evals`).then(r=>r.json()))};

  return <div className="shell">
    <header><div><div className="eyebrow">AI-ASSISTED GTM OPERATIONS</div><h1>SignalRoute <small>v2</small></h1><p>Turn inbound CRM events into researched, qualified, human-approved revenue actions.</p></div><div className="mode">{health?.aiMode||"loading"} · {health?.hubspotMode||"..."} CRM · {health?.persistence||"..."}</div></header>
    <nav className="tabs"><button className={view==="queue"?"active":""} onClick={()=>setView("queue")}>Revenue Queue</button><button className={view==="evals"?"active":""} onClick={loadEvals}>Evaluations</button></nav>

    {view==="queue" ? <>
      <section className="stats"><Stat label="Leads" value={metrics?.totalLeads??0}/><Stat label="Qualified" value={`${metrics?.qualificationRate??0}%`}/><Stat label="Awaiting approval" value={metrics?.awaitingApproval??0}/><Stat label="Demo pipeline" value={money(metrics?.estimatedQualifiedPipeline??0)}/></section>
      <div className="toolbar"><button className="primary" onClick={inject}>Simulate HubSpot webhook</button><button onClick={()=>action("/api/demo/reset")}>Reset demo</button><span>SQLite · human-in-the-loop · auditable automation</span></div>
      <main>
        <section className="panel list"><div className="panelTitle"><h2>Revenue queue</h2></div>{leads.map(l=><button key={l.id} className={`leadRow ${current?.id===l.id?"active":""}`} onClick={()=>setSelected(l.id)}><div className="avatar">{l.firstName[0]}{l.lastName[0]}</div><div className="leadText"><strong>{l.firstName} {l.lastName}</strong><small>{l.title} · {l.company}</small></div><div className={`pill ${l.priority||"new"}`}>{l.approvalStatus==="pending"?"REVIEW":l.approvalStatus==="approved"?"APPROVED":l.approvalStatus==="rejected"?"REJECTED":l.priority?.toUpperCase()||l.status.toUpperCase()}</div></button>)}</section>
        <section className="panel detail">{current?<>
          <div className="detailHead"><div><div className="eyebrow">{current.source}</div><h2>{current.company}</h2><p>{current.firstName} {current.lastName} · {current.title} · {current.country}</p></div><button className="primary" disabled={busy.includes(current.id)} onClick={()=>action(`/api/leads/${current.id}/process`)}>{current.score?"Re-run analysis":"Process lead"}</button></div>
          {current.approvalStatus==="pending"&&<div className="approval"><div><strong>Human review required</strong><small>CRM sync is blocked until approval.</small></div><div><button onClick={()=>action(`/api/leads/${current.id}/reject`)}>Reject</button><button className="success" onClick={()=>action(`/api/leads/${current.id}/approve`)}>Approve & sync</button></div></div>}
          <div className="scoreGrid"><Metric label="Lead score" value={current.score!==undefined?`${current.score}/100`:"—"}/><Metric label="Priority" value={current.priority||"Awaiting score"}/><Metric label="Route" value={current.route||"Awaiting score"}/><Metric label="Demo value" value={current.estimatedDealValue?money(current.estimatedDealValue):"—"}/></div>
          <div className="split"><Card title="Buying signals">{current.signals?.length?<ul>{current.signals.map(s=><li key={s}>{s}</li>)}</ul>:<Empty text="Run the workflow to enrich this account."/>}</Card><Card title="AI account brief">{current.accountSummary?<p>{current.accountSummary}</p>:<Empty text="Research is grounded in pipeline tools and lead signals."/>}</Card></div>
          <Card title="Personalized outreach">{current.outreach?<div className="outreach">{current.outreach}</div>:<Empty text="No generated message yet."/>}</Card>
          <div className="split"><Card title="Agent tool trace">{current.agentTrace?.length?current.agentTrace.map((t,i)=><div className="event" key={i}><span>↳</span><div><strong>{t.tool}</strong><p>{t.resultSummary}</p></div></div>):<Empty text="Tool calls appear after research runs."/>}</Card><Card title="Audit trail">{current.audit.length?current.audit.map((a,i)=><div className="event" key={i}><span>{a.ok?"✓":"!"}</span><div><strong>{a.step}</strong><p>{a.detail}</p></div></div>):<Empty text="Every automated action is logged here."/>}</Card></div>
        </>:<Empty text="No leads loaded."/>}</section>
      </main>
    </> : <section className="evalPanel"><div className="evalHero"><div><div className="eyebrow">QUALIFICATION EVALS</div><h2>Routing behavior, tested.</h2></div><strong>{evals?`${evals.accuracy}%`:"…"}</strong></div>{evals?.results?.map((e:any)=><div className="evalRow" key={e.id}><span><b>{e.label}</b><small>score {e.score}/100</small></span><span>Expected: {e.expected}</span><span>Actual: {e.actual}</span><span className={e.pass?"pass":"fail"}>{e.pass?"PASS ✓":"FAIL"}</span></div>)}</section>}
    <footer>Portfolio prototype · CRM event → enrichment → scoring → tool-grounded research → human approval → CRM sync.</footer>
  </div>
}
const Stat=({label,value}:{label:string;value:any})=><div className="stat"><span>{label}</span><strong>{value}</strong></div>;
const Metric=({label,value}:{label:string;value:any})=><div className="metric"><span>{label}</span><strong>{value}</strong></div>;
const Card=({title,children}:{title:string;children:React.ReactNode})=><div className="card"><h3>{title}</h3>{children}</div>;
const Empty=({text}:{text:string})=><p className="empty">{text}</p>;
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
