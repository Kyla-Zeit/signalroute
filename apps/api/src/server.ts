import "dotenv/config";
import cors from "cors";
import express, { type Request } from "express";
import {
  approveLead,
  DeterministicAiProvider,
  editOutreach,
  processLead,
  qualificationEvalCases,
  rejectLead,
  type Lead
} from "@signalroute/core";
import { fetchHubSpotContact, syncLeadToHubSpot } from "./hubspot.js";
import { OpenAiProvider } from "./openAiProvider.js";
import { getLead, listLeads, resetLeads, saveLead, storageInfo } from "./storage.js";
import { verifyHubSpotWebhook } from "./webhookSecurity.js";

interface RawRequest extends Request { rawBody?: string }

const app = express();
const port = Number(process.env.PORT || 8787);
app.use(cors());
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buffer) => { (req as RawRequest).rawBody = buffer.toString("utf8"); }
}));

const provider = () => process.env.OPENAI_API_KEY ? new OpenAiProvider() : new DeterministicAiProvider();

function metrics(leads: Lead[]) {
  const processed = leads.filter(lead => lead.score !== undefined);
  const decisions = leads.filter(lead => ["approved", "rejected"].includes(lead.approvalStatus ?? ""));
  const approved = leads.filter(lead => lead.approvalStatus === "approved");
  const qualified = processed.filter(lead => lead.priority !== "low");
  return {
    totalLeads: leads.length,
    processed: processed.length,
    highPriority: processed.filter(lead => lead.priority === "high").length,
    awaitingApproval: leads.filter(lead => lead.approvalStatus === "pending").length,
    approved: approved.length,
    rejected: leads.filter(lead => lead.approvalStatus === "rejected").length,
    synced: leads.filter(lead => lead.status === "synced").length,
    qualificationRate: processed.length ? Math.round(qualified.length / processed.length * 100) : 0,
    approvalRate: decisions.length ? Math.round(approved.length / decisions.length * 100) : 0,
    estimatedQualifiedPipeline: qualified.reduce((sum, lead) => sum + (lead.estimatedDealValue ?? 0), 0)
  };
}

app.get("/api/health", (_req, res) => res.json({
  ok: true,
  aiMode: process.env.OPENAI_API_KEY ? "openai-tools" : "deterministic-tools",
  hubspotMode: process.env.HUBSPOT_ACCESS_TOKEN ? "live" : "mock",
  persistence: storageInfo.engine
}));

app.get("/api/leads", (_req, res) => res.json(listLeads()));
app.get("/api/metrics", (_req, res) => res.json(metrics(listLeads())));

app.post("/api/leads/:id/process", async (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  const processed = await processLead(lead, provider());
  saveLead(processed);
  res.json(processed);
});

app.patch("/api/leads/:id/outreach", (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  if (typeof req.body?.outreach !== "string" || !req.body.outreach.trim()) {
    return res.status(400).json({ error: "outreach is required" });
  }
  const edited = editOutreach(lead, req.body.outreach);
  saveLead(edited);
  res.json(edited);
});

app.post("/api/leads/:id/approve", async (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found" });

  try {
    const approved = approveLead(lead);
    const sync = await syncLeadToHubSpot(approved);
    approved.status = sync.ok ? "synced" : "approved";
    approved.lifecycleStage = approved.priority === "high" ? "salesqualifiedlead" : "lead";
    approved.audit.push({
      at: new Date().toISOString(),
      step: "crm-sync",
      detail: sync.detail,
      ok: sync.ok
    });
    saveLead(approved);
    res.json(approved);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Approval failed" });
  }
});

app.post("/api/leads/:id/reject", (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  const rejected = rejectLead(lead);
  saveLead(rejected);
  res.json(rejected);
});

app.post("/api/webhooks/hubspot", async (req: RawRequest, res) => {
  const signature = req.header("x-hubspot-signature");
  if (!verifyHubSpotWebhook(req.rawBody ?? "", signature)) {
    return res.status(401).json({ error: "Invalid HubSpot webhook signature" });
  }

  const event = Array.isArray(req.body) ? req.body[0] : req.body;
  const id = `hub_${event?.objectId || Date.now()}`;
  let properties: Record<string, string | null | undefined> = {};

  if (event?.objectId && process.env.HUBSPOT_ACCESS_TOKEN) {
    try {
      properties = (await fetchHubSpotContact(String(event.objectId)))?.properties ?? {};
    } catch {
      // Accept the event and fall back to demo-safe fields rather than dropping it.
    }
  }

  const website = properties.website || event?.domain || "inboundcloud.ai";
  const domain = String(website).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const lead: Lead = {
    id,
    firstName: properties.firstname || event?.firstName || "Webhook",
    lastName: properties.lastname || event?.lastName || "Lead",
    email: properties.email || event?.email || `${id}@example.com`,
    title: properties.jobtitle || event?.title || "Director of Revenue",
    company: properties.company || event?.company || "Inbound Account",
    domain,
    country: properties.country || event?.country || "Canada",
    source: "HubSpot webhook",
    status: "new",
    approvalStatus: "not_required",
    audit: [{ at: new Date().toISOString(), step: "webhook", detail: "Inbound CRM event accepted.", ok: true }]
  };
  saveLead(lead);
  res.status(202).json({ accepted: true, leadId: id });
});

app.post("/api/demo/reset", (_req, res) => res.json({ ok: true, leads: resetLeads() }));

app.get("/api/evals", async (_req, res) => {
  const results = await Promise.all(qualificationEvalCases.map(async item => {
    const processed = await processLead(item.lead, new DeterministicAiProvider());
    return {
      id: item.id,
      label: item.label,
      expected: item.expected,
      actual: processed.priority,
      score: processed.score,
      pass: processed.priority === item.expected
    };
  }));
  const passed = results.filter(result => result.pass).length;
  res.json({
    cases: results.length,
    passed,
    accuracy: Math.round(passed / results.length * 100),
    results
  });
});

app.listen(port, () => console.log(`SignalRoute API listening on http://localhost:${port}`));
