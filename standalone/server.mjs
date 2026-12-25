// SignalRoute standalone demo server.
//
// Zero-dependency, local-first demo: simulated enrichment, deterministic
// scoring and routing, template-generated outreach drafts, and a mock CRM
// write-back. Nothing is emailed or sent anywhere, and no external service
// is contacted. The optional HubSpot and OpenAI adapters live in apps/api.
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

// Fictional demo people at fictional companies. No real prospect data.
const seed = [
  { id: "lead_001", firstName: "Maya", lastName: "Chen", email: "maya@northstarcloud.ai", title: "VP Sales", company: "Northstar Cloud", domain: "northstarcloud.ai", country: "Canada", source: "Simulated webhook", status: "new", approvalStatus: "not_required", audit: [] },
  { id: "lead_002", firstName: "Jon", lastName: "Bell", email: "jon@lakeshorelegal.ca", title: "Operations Manager", company: "Lakeshore Legal", domain: "lakeshorelegal.ca", country: "Canada", source: "Demo seed", status: "new", approvalStatus: "not_required", audit: [] },
  { id: "lead_003", firstName: "Priya", lastName: "Rao", email: "priya@vectorlabs.io", title: "Director of Growth", company: "Vector Labs", domain: "vectorlabs.io", country: "United States", source: "Demo seed", status: "new", approvalStatus: "not_required", audit: [] }
];

const evalCases = [
  { id: "eval_01", label: "Enterprise SaaS VP", expected: "high", lead: { id: "e1", firstName: "Ava", lastName: "Stone", email: "ava@atlascloud.ai", title: "VP Sales", company: "Atlas Cloud", domain: "atlascloud.ai", country: "Canada", source: "eval", status: "new", approvalStatus: "not_required", audit: [] } },
  { id: "eval_02", label: "Series B growth director", expected: "high", lead: { id: "e2", firstName: "Ben", lastName: "Fox", email: "ben@orbitlabs.io", title: "Director of Growth", company: "Orbit Labs", domain: "orbitlabs.io", country: "United States", source: "eval", status: "new", approvalStatus: "not_required", audit: [] } },
  { id: "eval_03", label: "Small business founder", expected: "medium", lead: { id: "e3", firstName: "Cara", lastName: "Lee", email: "cara@smallco.ca", title: "Founder", company: "SmallCo", domain: "smallco.ca", country: "Canada", source: "eval", status: "new", approvalStatus: "not_required", audit: [] } },
  { id: "eval_04", label: "Professional services ops", expected: "low", lead: { id: "e4", firstName: "Dev", lastName: "Singh", email: "dev@agency.ca", title: "Operations Manager", company: "Agency", domain: "agency.ca", country: "Canada", source: "eval", status: "new", approvalStatus: "not_required", audit: [] } },
  { id: "eval_05", label: "Enterprise technical buyer", expected: "high", lead: { id: "e5", firstName: "Ella", lastName: "Ray", email: "ella@matrixsystems.ai", title: "Head of Revenue Operations", company: "Matrix Systems AI", domain: "matrixsystems.ai", country: "United States", source: "eval", status: "new", approvalStatus: "not_required", audit: [] } },
  { id: "eval_06", label: "Small non-target contributor", expected: "low", lead: { id: "e6", firstName: "Finn", lastName: "Cole", email: "finn@localstudio.ca", title: "Coordinator", company: "Local Studio", domain: "localstudio.ca", country: "Canada", source: "eval", status: "new", approvalStatus: "not_required", audit: [] } }
];

const upsert = db.prepare(`INSERT INTO leads(id,payload,updated_at) VALUES(?,?,?)
  ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at`);
const selectAll = db.prepare("SELECT payload FROM leads ORDER BY rowid ASC");
const selectOne = db.prepare("SELECT payload FROM leads WHERE id=?");
const clear = db.prepare("DELETE FROM leads");

function saveLead(lead) { upsert.run(lead.id, JSON.stringify(lead), new Date().toISOString()); return lead; }
function listLeads() { return selectAll.all().map(row => JSON.parse(row.payload)); }
function getLead(id) { const row = selectOne.get(id); return row ? JSON.parse(row.payload) : null; }
function reset() { clear.run(); seed.forEach(x => saveLead(structuredClone(x))); return listLeads(); }
if (!listLeads().length) reset();

function enrich(lead) {
  const enterprise = /cloud|labs|systems|data|software|ai|tech|platform/.test((lead.domain + " " + lead.company).toLowerCase());
  return enterprise
    ? { employeeCount: 420, industry: "B2B SaaS", fundingStage: "Series B", signals: ["Hiring across revenue roles", "Expanding into a new market", "Recently launched an enterprise plan"] }
    : { employeeCount: 85, industry: "Professional Services", fundingStage: "Bootstrapped", signals: ["Growing inbound demand", "Small revenue team"] };
}

const TARGET_COUNTRIES = new Set(["canada", "united states", "usa", "us", "u.s.", "u.s.a."]);
function score(lead) {
  let value = 20;
  const reasons = ["Known business email"];
  if ((lead.employeeCount ?? 0) >= 200) { value += 25; reasons.push("200+ employees"); }
  if ((lead.industry ?? "").includes("SaaS")) { value += 20; reasons.push("Target SaaS industry"); }
  if (/\b(vp|vice president|head|director|chief|founder|owner)\b/i.test(lead.title)) { value += 20; reasons.push("Senior decision-maker"); }
  if (TARGET_COUNTRIES.has(String(lead.country ?? "").trim().toLowerCase())) { value += 10; reasons.push("Target geography"); }
  if ((lead.signals ?? []).length >= 2) { value += 5; reasons.push("Multiple buying signals"); }
  value = Math.min(value, 100);
  return { score: value, priority: value >= 80 ? "high" : value >= 55 ? "medium" : "low", reasons };
}
function route(lead) {
  return (lead.score ?? 0) >= 80 && (lead.employeeCount ?? 0) >= 200
    ? "Enterprise / North America"
    : (lead.score ?? 0) >= 55 ? "Commercial / North America" : "Nurture / Self-serve";
}
function estimate(priority) { return priority === "high" ? 75000 : priority === "medium" ? 25000 : 5000; }
const cad = n => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n);

function processLead(input) {
  const lead = structuredClone(input);
  lead.audit ??= [];
  const log = (step, detail, ok = true) => lead.audit.push({ at: new Date().toISOString(), step, detail, ok });

  Object.assign(lead, enrich(lead), { status: "enriched" });
  log("enrichment", `Simulated enrichment added a company profile and ${lead.signals.length} buying signals.`);

  const scored = score(lead);
  Object.assign(lead, scored, { status: "scored", estimatedDealValue: estimate(scored.priority) });
  log("scoring", `Lead scored ${scored.score}/100 (${scored.priority}); estimated demo value ${cad(lead.estimatedDealValue)}.`);

  const signals = lead.signals ?? [];
  lead.agentTrace = [
    { at: new Date().toISOString(), tool: "getCompanySnapshot", resultSummary: `${lead.company}: ${lead.industry}, ${lead.employeeCount} employees (simulated)` },
    { at: new Date().toISOString(), tool: "getBuyingSignals", resultSummary: `${signals.length} simulated buying signal(s) returned` },
    { at: new Date().toISOString(), tool: "calculateLeadScore", resultSummary: `${scored.score}/100 (${scored.priority})` }
  ];

  lead.accountSummary = `${lead.company} is a ${lead.fundingStage === "Bootstrapped" ? "bootstrapped" : lead.fundingStage} ${lead.industry} company with approximately ${lead.employeeCount} employees. ${signals[0]}.`;
  lead.outreach = `Hi ${lead.firstName}, I noticed a buying signal at ${lead.company}: ${signals[0].toLowerCase()}. I work on systems that help revenue teams turn repeatable plays into automated workflows. Given your role as ${lead.title}, I thought the overlap might be relevant. Open to comparing notes?`;
  lead.researchRationale = scored.reasons;
  lead.status = "researched";
  log("research", `Template account brief and outreach draft generated from ${lead.agentTrace.length} deterministic tool results. Nothing was sent.`);

  lead.route = route(lead);
  lead.status = "awaiting_approval";
  lead.approvalStatus = "pending";
  log("routing", `Recommended ${lead.route}. Human approval is required before the mock CRM sync.`);
  return lead;
}

function requirePending(lead, action) {
  if (lead.approvalStatus !== "pending") {
    const error = new Error(`Cannot ${action}: this lead is not awaiting review. Process it first, or reset the demo after a decision.`);
    error.status = 409;
    throw error;
  }
}
function editLead(lead, outreach) {
  requirePending(lead, "edit the outreach draft");
  const out = structuredClone(lead);
  out.outreach = outreach.trim();
  out.audit.push({ at: new Date().toISOString(), step: "human-edit", detail: "Outreach draft edited during human review. Nothing was sent.", ok: true });
  return out;
}
function approve(lead) {
  requirePending(lead, "approve");
  if (!lead.outreach) throw new Error("Lead must be processed before approval.");
  const out = structuredClone(lead);
  out.approvalStatus = "approved";
  out.approvedAt = new Date().toISOString();
  out.status = "synced";
  out.lifecycleStage = out.priority === "high" ? "salesqualifiedlead" : "lead";
  out.audit.push({ at: out.approvedAt, step: "human-approval", detail: "Outreach draft and route approved. Approval does not send a message.", ok: true });
  out.audit.push({ at: new Date().toISOString(), step: "crm-sync", detail: `Mock CRM write-back recorded locally; lifecycle stage → ${out.lifecycleStage}. No external system was contacted.`, ok: true });
  return out;
}
function reject(lead) {
  requirePending(lead, "reject");
  const out = structuredClone(lead);
  out.approvalStatus = "rejected";
  out.rejectedAt = new Date().toISOString();
  out.status = "rejected";
  out.audit.push({ at: out.rejectedAt, step: "human-approval", detail: "Outreach draft rejected. No CRM sync was performed, and no message was sent.", ok: true });
  return out;
}

function metrics() {
  const leads = listLeads();
  const processed = leads.filter(l => l.score !== undefined);
  const qualified = processed.filter(l => l.priority !== "low");
  const decisions = leads.filter(l => ["approved", "rejected"].includes(l.approvalStatus));
  const approved = leads.filter(l => l.approvalStatus === "approved");
  return {
    totalLeads: leads.length,
    processed: processed.length,
    highPriority: processed.filter(l => l.priority === "high").length,
    awaitingApproval: leads.filter(l => l.approvalStatus === "pending").length,
    approved: approved.length,
    rejected: leads.filter(l => l.approvalStatus === "rejected").length,
    synced: leads.filter(l => l.status === "synced").length,
    qualificationRate: processed.length ? Math.round(qualified.length / processed.length * 100) : 0,
    approvalRate: decisions.length ? Math.round(approved.length / decisions.length * 100) : 0,
    estimatedQualifiedPipeline: qualified.reduce((sum, l) => sum + (l.estimatedDealValue ?? 0), 0)
  };
}
function evalResults() {
  const results = evalCases.map(item => {
    const p = processLead(item.lead);
    return { id: item.id, label: item.label, expected: item.expected, actual: p.priority, score: p.score, pass: p.priority === item.expected };
  });
  const passed = results.filter(r => r.pass).length;
  return { cases: results.length, passed, accuracy: Math.round(passed / results.length * 100), results };
}

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
function json(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...SECURITY_HEADERS });
  res.end(JSON.stringify(data));
}
const MAX_BODY_BYTES = 64 * 1024;
function body(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        const error = new Error("Request body is too large.");
        error.status = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text) return resolve({});
      try { resolve(JSON.parse(text)); }
      catch {
        const error = new Error("Request body must be valid JSON.");
        error.status = 400;
        reject(error);
      }
    });
    req.on("error", reject);
  });
}
function cleanText(value, fallback, maxLength = 120) {
  const text = typeof value === "string" ? value.trim().slice(0, maxLength) : "";
  return text || fallback;
}
function serveFile(req, res, pathname) {
  let rel;
  try { rel = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1)); }
  catch { res.writeHead(400, SECURITY_HEADERS); return res.end("Bad request"); }
  const file = path.resolve(publicDir, rel);
  if (file !== publicDir && !file.startsWith(publicDir + path.sep)) {
    res.writeHead(404, SECURITY_HEADERS);
    return res.end("Not found");
  }
  let stat;
  try { stat = fs.statSync(file); } catch { stat = null; }
  if (!stat?.isFile()) { res.writeHead(404, SECURITY_HEADERS); return res.end("Not found"); }
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };
  res.writeHead(200, {
    "content-type": types[path.extname(file)] || "application/octet-stream",
    "cache-control": "no-cache",
    ...SECURITY_HEADERS
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}

export const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://localhost");

    if (u.pathname === "/favicon.ico") { res.writeHead(204, SECURITY_HEADERS); return res.end(); }

    if (u.pathname === "/api/health" && req.method === "GET") {
      return json(res, 200, {
        ok: true,
        demo: true,
        aiMode: "deterministic-template",
        hubspotMode: "mock",
        crmMode: "mock",
        sending: "disabled",
        outreach: "draft-only",
        persistence: "SQLite"
      });
    }
    if (u.pathname === "/api/leads" && req.method === "GET") return json(res, 200, listLeads());
    if (u.pathname === "/api/metrics" && req.method === "GET") return json(res, 200, metrics());
    if (u.pathname === "/api/evals" && req.method === "GET") return json(res, 200, evalResults());
    if (u.pathname === "/api/demo/reset" && req.method === "POST") return json(res, 200, { ok: true, leads: reset() });

    // Simulated inbound event. This endpoint never contacts HubSpot; the
    // optional live webhook adapter lives in apps/api.
    if (u.pathname === "/api/webhooks/hubspot" && req.method === "POST") {
      const e = await body(req);
      const email = cleanText(e.email, "", 160);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json(res, 400, { error: "email must be a valid email address" });
      }
      const id = `sim_${Date.now()}`;
      const lead = {
        id,
        firstName: cleanText(e.firstName, "Webhook", 60),
        lastName: cleanText(e.lastName, "Lead", 60),
        email: email || `${id}@example.com`,
        title: cleanText(e.title, "Director of Revenue"),
        company: cleanText(e.company, "Inbound Account"),
        domain: cleanText(e.domain, "inboundcloud.ai", 120).replace(/^https?:\/\//i, "").replace(/\/.*$/, ""),
        country: cleanText(e.country, "Canada", 60),
        source: "Simulated webhook",
        status: "new",
        approvalStatus: "not_required",
        audit: [{ at: new Date().toISOString(), step: "webhook", detail: "Simulated inbound CRM event accepted locally. HubSpot was not contacted.", ok: true }]
      };
      saveLead(lead);
      return json(res, 202, { accepted: true, simulated: true, leadId: id });
    }

    let m = u.pathname.match(/^\/api\/leads\/([^/]+)\/process$/);
    if (m && req.method === "POST") {
      const lead = getLead(decodeURIComponent(m[1]));
      if (!lead) return json(res, 404, { error: "Lead not found" });
      if (["approved", "rejected"].includes(lead.approvalStatus)) {
        return json(res, 409, { error: "A decision has already been recorded for this lead. Reset the demo to run it again." });
      }
      const processed = processLead(lead);
      saveLead(processed);
      return json(res, 200, processed);
    }

    m = u.pathname.match(/^\/api\/leads\/([^/]+)\/outreach$/);
    if (m && req.method === "PATCH") {
      const lead = getLead(decodeURIComponent(m[1]));
      if (!lead) return json(res, 404, { error: "Lead not found" });
      const payload = await body(req);
      if (typeof payload.outreach !== "string" || !payload.outreach.trim()) {
        return json(res, 400, { error: "outreach is required" });
      }
      if (payload.outreach.length > 4000) return json(res, 400, { error: "outreach must be 4,000 characters or fewer" });
      const edited = editLead(lead, payload.outreach);
      saveLead(edited);
      return json(res, 200, edited);
    }

    m = u.pathname.match(/^\/api\/leads\/([^/]+)\/approve$/);
    if (m && req.method === "POST") {
      const lead = getLead(decodeURIComponent(m[1]));
      if (!lead) return json(res, 404, { error: "Lead not found" });
      const out = approve(lead);
      saveLead(out);
      return json(res, 200, out);
    }

    m = u.pathname.match(/^\/api\/leads\/([^/]+)\/reject$/);
    if (m && req.method === "POST") {
      const lead = getLead(decodeURIComponent(m[1]));
      if (!lead) return json(res, 404, { error: "Lead not found" });
      const out = reject(lead);
      saveLead(out);
      return json(res, 200, out);
    }

    if (u.pathname.startsWith("/api/")) return json(res, 404, { error: "Not found" });
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
    return serveFile(req, res, u.pathname);
  } catch (error) {
    const status = Number(error?.status) || 500;
    if (!res.headersSent) json(res, status, { error: status === 500 ? "Internal server error" : error.message });
    else res.end();
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8787);
  // Loopback by default so the demo is not exposed on the local network.
  // Container hosts set HOST=0.0.0.0 (see Dockerfile).
  const host = process.env.HOST || "127.0.0.1";
  server.listen(port, host, () => console.log(`SignalRoute demo (sending disabled, mock CRM): http://${host}:${port}`));
}
