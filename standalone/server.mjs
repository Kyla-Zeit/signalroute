import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const dbSetting = process.env.SIGNALROUTE_DB || path.join(__dirname, "data", "signalroute.db");
if (dbSetting !== ":memory:") fs.mkdirSync(path.dirname(dbSetting), { recursive: true });
const db = new DatabaseSync(dbSetting);

db.exec(`CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`);

const seed = [
  {id:"lead_001",firstName:"Maya",lastName:"Chen",email:"maya@northstarcloud.ai",title:"VP Sales",company:"Northstar Cloud",domain:"northstarcloud.ai",country:"Canada",source:"HubSpot webhook",status:"new",approvalStatus:"not_required",audit:[]},
  {id:"lead_002",firstName:"Jon",lastName:"Bell",email:"jon@lakeshorelegal.ca",title:"Operations Manager",company:"Lakeshore Legal",domain:"lakeshorelegal.ca",country:"Canada",source:"Website",status:"new",approvalStatus:"not_required",audit:[]},
  {id:"lead_003",firstName:"Priya",lastName:"Rao",email:"priya@vectorlabs.io",title:"Director of Growth",company:"Vector Labs",domain:"vectorlabs.io",country:"United States",source:"Apollo import",status:"new",approvalStatus:"not_required",audit:[]}
];

const evalCases = [
  {id:"eval_01",label:"Enterprise SaaS VP",expected:"high",lead:{id:"e1",firstName:"Ava",lastName:"Stone",email:"ava@atlascloud.ai",title:"VP Sales",company:"Atlas Cloud",domain:"atlascloud.ai",country:"Canada",source:"eval",status:"new",approvalStatus:"not_required",audit:[]}},
  {id:"eval_02",label:"Series B growth director",expected:"high",lead:{id:"e2",firstName:"Ben",lastName:"Fox",email:"ben@orbitlabs.io",title:"Director of Growth",company:"Orbit Labs",domain:"orbitlabs.io",country:"United States",source:"eval",status:"new",approvalStatus:"not_required",audit:[]}},
  {id:"eval_03",label:"Small business founder",expected:"medium",lead:{id:"e3",firstName:"Cara",lastName:"Lee",email:"cara@smallco.ca",title:"Founder",company:"SmallCo",domain:"smallco.ca",country:"Canada",source:"eval",status:"new",approvalStatus:"not_required",audit:[]}},
  {id:"eval_04",label:"Professional services ops",expected:"low",lead:{id:"e4",firstName:"Dev",lastName:"Singh",email:"dev@agency.ca",title:"Operations Manager",company:"Agency",domain:"agency.ca",country:"Canada",source:"eval",status:"new",approvalStatus:"not_required",audit:[]}},
  {id:"eval_05",label:"Enterprise technical buyer",expected:"high",lead:{id:"e5",firstName:"Ella",lastName:"Ray",email:"ella@matrixsystems.ai",title:"Head of Revenue Operations",company:"Matrix Systems AI",domain:"matrixsystems.ai",country:"United States",source:"eval",status:"new",approvalStatus:"not_required",audit:[]}},
  {id:"eval_06",label:"Small non-target contributor",expected:"low",lead:{id:"e6",firstName:"Finn",lastName:"Cole",email:"finn@localstudio.ca",title:"Coordinator",company:"Local Studio",domain:"localstudio.ca",country:"Canada",source:"eval",status:"new",approvalStatus:"not_required",audit:[]}}
];

const upsert = db.prepare(`INSERT INTO leads(id,payload,updated_at) VALUES(?,?,?)
  ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at`);
const selectAll = db.prepare("SELECT payload FROM leads ORDER BY updated_at DESC");
const selectOne = db.prepare("SELECT payload FROM leads WHERE id=?");
const clear = db.prepare("DELETE FROM leads");

function saveLead(lead){ upsert.run(lead.id, JSON.stringify(lead), new Date().toISOString()); return lead; }
function listLeads(){ return selectAll.all().map(row=>JSON.parse(row.payload)); }
function getLead(id){ const row=selectOne.get(id); return row ? JSON.parse(row.payload) : null; }
function reset(){ clear.run(); seed.forEach(x=>saveLead(structuredClone(x))); return listLeads(); }
if(!listLeads().length) reset();

function enrich(lead){
  const enterprise=/cloud|labs|systems|data|software|ai|tech|platform/.test((lead.domain+" "+lead.company).toLowerCase());
  return enterprise
    ? {employeeCount:420,industry:"B2B SaaS",fundingStage:"Series B",signals:["Hiring across revenue roles","Expanding into a new market","Recently launched an enterprise plan"]}
    : {employeeCount:85,industry:"Professional Services",fundingStage:"Bootstrapped",signals:["Growing inbound demand","Small revenue team"]};
}
function score(lead){
  let score=20; const reasons=["Known business email"];
  if((lead.employeeCount??0)>=200){score+=25;reasons.push("200+ employees")}
  if((lead.industry??"").includes("SaaS")){score+=20;reasons.push("Target SaaS industry")}
  if(/vp|vice president|head|director|chief|founder|owner/i.test(lead.title)){score+=20;reasons.push("Senior decision-maker")}
  if(/canada|united states|usa|us/i.test(lead.country)){score+=10;reasons.push("Target geography")}
  if((lead.signals??[]).length>=2){score+=5;reasons.push("Multiple buying signals")}
  score=Math.min(score,100);
  return {score,priority:score>=80?"high":score>=55?"medium":"low",reasons};
}
function route(lead){return (lead.score??0)>=80&&(lead.employeeCount??0)>=200?"Enterprise / North America":(lead.score??0)>=55?"Commercial / North America":"Nurture / Self-serve"}
function estimate(priority){return priority==="high"?75000:priority==="medium"?25000:5000}

function processLead(input){
  const lead=structuredClone(input);
  lead.audit??=[];
  const log=(step,detail,ok=true)=>lead.audit.push({at:new Date().toISOString(),step,detail,ok});
  Object.assign(lead,enrich(lead),{status:"enriched"}); log("enrichment",`Added company profile and ${lead.signals.length} buying signals.`);

  const s=score(lead);
  Object.assign(lead,s,{status:"scored",estimatedDealValue:estimate(s.priority)});
  log("scoring",`Lead scored ${s.score}/100 (${s.priority}); estimated demo value $${lead.estimatedDealValue.toLocaleString()}.`);

  lead.agentTrace=[];
  const company={company:lead.company,domain:lead.domain,industry:lead.industry,employeeCount:lead.employeeCount,fundingStage:lead.fundingStage};
  lead.agentTrace.push({at:new Date().toISOString(),tool:"getCompanySnapshot",resultSummary:`${lead.company}: ${lead.industry}, ${lead.employeeCount} employees`});
  const signals=lead.signals??[];
  lead.agentTrace.push({at:new Date().toISOString(),tool:"getBuyingSignals",resultSummary:`${signals.length} buying signal(s) returned`});
  const grounded=score(lead);
  lead.agentTrace.push({at:new Date().toISOString(),tool:"calculateLeadScore",resultSummary:`${grounded.score}/100 (${grounded.priority})`});

  lead.accountSummary=`${company.company} is a ${company.fundingStage} ${company.industry} with approximately ${company.employeeCount} employees. ${signals[0]}.`;
  lead.outreach=`Hi ${lead.firstName}, I noticed ${lead.company} ${signals[0].toLowerCase()}. I work on systems that help revenue teams turn repeatable plays into automated workflows. Given your role as ${lead.title}, I thought the overlap might be relevant. Open to comparing notes?`;
  lead.researchRationale=grounded.reasons;
  lead.status="researched";
  log("agent",`Generated account research and outreach after ${lead.agentTrace.length} grounded tool calls.`);

  lead.route=route(lead);
  lead.status="awaiting_approval";
  lead.approvalStatus="pending";
  log("routing",`Recommended ${lead.route}. Human approval required before CRM sync.`);
  return lead;
}
function editLead(lead,outreach){
  const out=structuredClone(lead); out.outreach=outreach.trim();
  out.audit.push({at:new Date().toISOString(),step:"human-edit",detail:"Outreach copy edited before approval.",ok:true});
  return out;
}
function approve(lead){
  if(!lead.outreach) throw new Error("Lead must be processed before approval.");
  const out=structuredClone(lead); out.approvalStatus="approved"; out.approvedAt=new Date().toISOString(); out.status="synced";
  out.lifecycleStage=out.priority==="high"?"salesqualifiedlead":"lead";
  out.audit.push({at:out.approvedAt,step:"human-approval",detail:"Outreach and route approved for CRM synchronization.",ok:true});
  out.audit.push({at:new Date().toISOString(),step:"crm-sync",detail:`Mock HubSpot write-back completed; lifecycle stage → ${out.lifecycleStage}.`,ok:true});
  return out;
}
function reject(lead){
  const out=structuredClone(lead); out.approvalStatus="rejected"; out.rejectedAt=new Date().toISOString(); out.status="rejected";
  out.audit.push({at:out.rejectedAt,step:"human-approval",detail:"Suggested outreach rejected. CRM sync was not performed.",ok:true});
  return out;
}
function metrics(){
  const leads=listLeads(), processed=leads.filter(l=>l.score!==undefined);
  const qualified=processed.filter(l=>l.priority!=="low");
  const decisions=leads.filter(l=>["approved","rejected"].includes(l.approvalStatus));
  const approved=leads.filter(l=>l.approvalStatus==="approved");
  return {
    totalLeads:leads.length,
    processed:processed.length,
    highPriority:processed.filter(l=>l.priority==="high").length,
    awaitingApproval:leads.filter(l=>l.approvalStatus==="pending").length,
    approved:approved.length,
    rejected:leads.filter(l=>l.approvalStatus==="rejected").length,
    synced:leads.filter(l=>l.status==="synced").length,
    qualificationRate:processed.length?Math.round(qualified.length/processed.length*100):0,
    approvalRate:decisions.length?Math.round(approved.length/decisions.length*100):0,
    estimatedQualifiedPipeline:qualified.reduce((sum,l)=>sum+(l.estimatedDealValue??0),0)
  };
}
function evalResults(){
  const results=evalCases.map(item=>{const p=processLead(item.lead);return {id:item.id,label:item.label,expected:item.expected,actual:p.priority,score:p.score,pass:p.priority===item.expected}});
  const passed=results.filter(r=>r.pass).length;
  return {cases:results.length,passed,accuracy:Math.round(passed/results.length*100),results};
}
function json(res,status,data){res.writeHead(status,{"content-type":"application/json","access-control-allow-origin":"*"});res.end(JSON.stringify(data))}
function body(req){return new Promise((resolve,reject)=>{let s="";req.on("data",d=>s+=d);req.on("end",()=>{try{resolve(s?JSON.parse(s):{})}catch(e){reject(e)}});req.on("error",reject)})}
function serveFile(req,res){
  const url=new URL(req.url,"http://localhost"); let rel=url.pathname==="/"?"index.html":url.pathname.slice(1); rel=rel.replace(/\.\./g,"");
  const file=path.join(publicDir,rel); if(!file.startsWith(publicDir)||!fs.existsSync(file)){res.writeHead(404);return res.end("Not found")}
  const ext=path.extname(file); const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml"};
  res.writeHead(200,{"content-type":types[ext]||"text/plain"}); fs.createReadStream(file).pipe(res);
}

export const server=http.createServer(async(req,res)=>{
  if(req.method==="OPTIONS"){res.writeHead(204,{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PATCH,OPTIONS","access-control-allow-headers":"content-type"});return res.end()}
  const u=new URL(req.url,"http://localhost");

  if(u.pathname==="/api/health") return json(res,200,{ok:true,aiMode:"deterministic-tools",hubspotMode:"mock",persistence:"SQLite"});
  if(u.pathname==="/api/leads"&&req.method==="GET") return json(res,200,listLeads());
  if(u.pathname==="/api/metrics"&&req.method==="GET") return json(res,200,metrics());
  if(u.pathname==="/api/evals"&&req.method==="GET") return json(res,200,evalResults());
  if(u.pathname==="/api/demo/reset"&&req.method==="POST") return json(res,200,{ok:true,leads:reset()});

  if(u.pathname==="/api/webhooks/hubspot"&&req.method==="POST"){
    const e=await body(req); const id=`hub_${Date.now()}`;
    const lead={id,firstName:e.firstName||"Webhook",lastName:e.lastName||"Lead",email:e.email||`${id}@example.com`,title:e.title||"Director of Revenue",company:e.company||"Inbound Account",domain:e.domain||"inboundcloud.ai",country:e.country||"Canada",source:"HubSpot webhook",status:"new",approvalStatus:"not_required",audit:[{at:new Date().toISOString(),step:"webhook",detail:"Inbound CRM event accepted.",ok:true}]};
    saveLead(lead); return json(res,202,{accepted:true,leadId:id});
  }

  let m=u.pathname.match(/^\/api\/leads\/([^/]+)\/process$/);
  if(m&&req.method==="POST"){
    const lead=getLead(m[1]); if(!lead)return json(res,404,{error:"Lead not found"});
    const processed=processLead(lead); saveLead(processed); return json(res,200,processed);
  }

  m=u.pathname.match(/^\/api\/leads\/([^/]+)\/outreach$/);
  if(m&&req.method==="PATCH"){
    const lead=getLead(m[1]); if(!lead)return json(res,404,{error:"Lead not found"});
    const payload=await body(req); if(typeof payload.outreach!=="string"||!payload.outreach.trim())return json(res,400,{error:"outreach is required"});
    const edited=editLead(lead,payload.outreach); saveLead(edited); return json(res,200,edited);
  }

  m=u.pathname.match(/^\/api\/leads\/([^/]+)\/approve$/);
  if(m&&req.method==="POST"){
    const lead=getLead(m[1]); if(!lead)return json(res,404,{error:"Lead not found"});
    try{const out=approve(lead);saveLead(out);return json(res,200,out)}catch(e){return json(res,400,{error:e.message})}
  }

  m=u.pathname.match(/^\/api\/leads\/([^/]+)\/reject$/);
  if(m&&req.method==="POST"){
    const lead=getLead(m[1]); if(!lead)return json(res,404,{error:"Lead not found"});
    const out=reject(lead); saveLead(out); return json(res,200,out);
  }

  return serveFile(req,res);
});

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8787);
  server.listen(port,()=>console.log(`SignalRoute v2 demo: http://localhost:${port}`));
}
