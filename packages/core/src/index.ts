export type LeadPriority = "low" | "medium" | "high";
export type ApprovalStatus = "not_required" | "pending" | "approved" | "rejected";
export type LeadStatus =
  | "new"
  | "enriched"
  | "scored"
  | "researched"
  | "awaiting_approval"
  | "approved"
  | "rejected"
  | "routed"
  | "synced"
  | "failed";

export interface AuditEvent {
  at: string;
  step: string;
  detail: string;
  ok: boolean;
}

export interface AgentToolCall {
  at: string;
  tool: "getCompanySnapshot" | "getBuyingSignals" | "calculateLeadScore";
  resultSummary: string;
}

export interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  title: string;
  company: string;
  domain: string;
  country: string;
  source: string;
  employeeCount?: number;
  industry?: string;
  fundingStage?: string;
  signals?: string[];
  score?: number;
  priority?: LeadPriority;
  route?: string;
  accountSummary?: string;
  outreach?: string;
  researchRationale?: string[];
  agentTrace?: AgentToolCall[];
  approvalStatus?: ApprovalStatus;
  approvedAt?: string;
  rejectedAt?: string;
  estimatedDealValue?: number;
  lifecycleStage?: string;
  status: LeadStatus;
  audit: AuditEvent[];
}

export interface EnrichmentResult {
  employeeCount: number;
  industry: string;
  fundingStage: string;
  signals: string[];
}

export interface ResearchResult {
  summary: string;
  outreach: string;
  rationale: string[];
}

export interface AiProvider {
  research(lead: Lead, tools: AgentToolbox): Promise<ResearchResult>;
}

export interface AgentToolbox {
  getCompanySnapshot(): Pick<Lead, "company" | "domain" | "industry" | "employeeCount" | "fundingStage">;
  getBuyingSignals(): string[];
  calculateLeadScore(): { score: number; priority: LeadPriority; reasons: string[] };
}

export function enrichLead(lead: Lead): EnrichmentResult {
  const haystack = `${lead.domain} ${lead.company}`.toLowerCase();
  const targetTech = /cloud|labs|systems|data|software|ai|tech|platform/.test(haystack);
  const employeeCount = targetTech ? 420 : 85;
  const industry = targetTech ? "B2B SaaS" : "Professional Services";
  const fundingStage = targetTech ? "Series B" : "Bootstrapped";
  const signals = targetTech
    ? ["Hiring across revenue roles", "Expanding into a new market", "Recently launched an enterprise plan"]
    : ["Growing inbound demand", "Small revenue team"];
  return { employeeCount, industry, fundingStage, signals };
}

export function scoreLead(lead: Lead): { score: number; priority: LeadPriority; reasons: string[] } {
  let score = 20;
  const reasons: string[] = ["Known business email"];

  if ((lead.employeeCount ?? 0) >= 200) {
    score += 25;
    reasons.push("200+ employees");
  }
  if ((lead.industry ?? "").includes("SaaS")) {
    score += 20;
    reasons.push("Target SaaS industry");
  }
  if (/\b(vp|vice president|head|director|chief|founder|owner)\b/i.test(lead.title)) {
    score += 20;
    reasons.push("Senior decision-maker");
  }
  if (["canada", "united states", "usa", "us", "u.s.", "u.s.a."].includes(lead.country.trim().toLowerCase())) {
    score += 10;
    reasons.push("Target geography");
  }
  if ((lead.signals ?? []).length >= 2) {
    score += 5;
    reasons.push("Multiple buying signals");
  }

  score = Math.min(score, 100);
  const priority: LeadPriority = score >= 80 ? "high" : score >= 55 ? "medium" : "low";
  return { score, priority, reasons };
}

export function routeLead(lead: Lead): string {
  if ((lead.score ?? 0) >= 80 && (lead.employeeCount ?? 0) >= 200) return "Enterprise / North America";
  if ((lead.score ?? 0) >= 55) return "Commercial / North America";
  return "Nurture / Self-serve";
}

export function estimateDealValue(priority: LeadPriority): number {
  return priority === "high" ? 75000 : priority === "medium" ? 25000 : 5000;
}

export function createToolbox(lead: Lead, trace: AgentToolCall[] = []): AgentToolbox {
  const record = (tool: AgentToolCall["tool"], resultSummary: string) =>
    trace.push({ at: new Date().toISOString(), tool, resultSummary });

  return {
    getCompanySnapshot: () => {
      const result = {
        company: lead.company,
        domain: lead.domain,
        industry: lead.industry,
        employeeCount: lead.employeeCount,
        fundingStage: lead.fundingStage
      };
      record("getCompanySnapshot", `${lead.company}: ${lead.industry ?? "unknown industry"}, ${lead.employeeCount ?? "unknown"} employees`);
      return result;
    },
    getBuyingSignals: () => {
      const result = lead.signals ?? [];
      record("getBuyingSignals", `${result.length} buying signal(s) returned`);
      return result;
    },
    calculateLeadScore: () => {
      const result = scoreLead(lead);
      record("calculateLeadScore", `${result.score}/100 (${result.priority})`);
      return result;
    }
  };
}

export class DeterministicAiProvider implements AiProvider {
  async research(lead: Lead, tools: AgentToolbox): Promise<ResearchResult> {
    const company = tools.getCompanySnapshot();
    const signals = tools.getBuyingSignals();
    const score = tools.calculateLeadScore();

    const summary = `${company.company} is a ${company.fundingStage === "Bootstrapped" ? "bootstrapped" : company.fundingStage ?? "growing"} ${company.industry ?? "company"} company with approximately ${company.employeeCount ?? "unknown"} employees. ${signals[0] ?? "No major buying signal was detected."}`;
    const outreach = `Hi ${lead.firstName}, I noticed a buying signal at ${lead.company}: ${signals[0]?.toLowerCase() ?? "the team is growing"}. I work on systems that help revenue teams turn repeatable plays into automated workflows. Given your role as ${lead.title}, I thought the overlap might be relevant. Open to comparing notes?`;
    return { summary, outreach, rationale: score.reasons };
  }
}

export async function processLead(input: Lead, ai: AiProvider = new DeterministicAiProvider()): Promise<Lead> {
  const lead: Lead = structuredClone(input);
  lead.audit ??= [];
  const log = (step: string, detail: string, ok = true) =>
    lead.audit.push({ at: new Date().toISOString(), step, detail, ok });

  try {
    const enriched = enrichLead(lead);
    Object.assign(lead, enriched, { status: "enriched" as const });
    log("enrichment", `Simulated enrichment added a company profile and ${enriched.signals.length} buying signals.`);

    const scored = scoreLead(lead);
    Object.assign(lead, scored, {
      status: "scored" as const,
      estimatedDealValue: estimateDealValue(scored.priority)
    });
    log("scoring", `Lead scored ${scored.score}/100 (${scored.priority}); estimated demo value ${new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(lead.estimatedDealValue ?? 0)}.`);

    const trace: AgentToolCall[] = [];
    const research = await ai.research(lead, createToolbox(lead, trace));
    Object.assign(lead, {
      accountSummary: research.summary,
      outreach: research.outreach,
      researchRationale: research.rationale,
      agentTrace: trace,
      status: "researched" as const
    });
    log("research", `Generated account research and an outreach draft after ${trace.length} tool call(s). Nothing was sent.`);

    lead.route = routeLead(lead);
    lead.status = "awaiting_approval";
    lead.approvalStatus = "pending";
    log("routing", `Recommended ${lead.route}. Human approval is required before CRM sync.`);
    return lead;
  } catch (error) {
    lead.status = "failed";
    log("pipeline", error instanceof Error ? error.message : "Unknown processing error", false);
    return lead;
  }
}

function requirePending(lead: Lead, action: string): void {
  if (lead.approvalStatus !== "pending") {
    throw new Error(`Cannot ${action}: this lead is not awaiting review. Process it first, or reset the demo after a decision.`);
  }
}

export function editOutreach(input: Lead, outreach: string): Lead {
  const lead = structuredClone(input);
  requirePending(lead, "edit the outreach draft");
  lead.outreach = outreach.trim();
  lead.audit.push({
    at: new Date().toISOString(),
    step: "human-edit",
    detail: "Outreach draft edited during human review. Nothing was sent.",
    ok: true
  });
  return lead;
}

export function approveLead(input: Lead): Lead {
  const lead = structuredClone(input);
  requirePending(lead, "approve");
  if (!lead.outreach) throw new Error("Lead must be processed before approval.");
  lead.approvalStatus = "approved";
  lead.approvedAt = new Date().toISOString();
  lead.status = "approved";
  lead.audit.push({
    at: lead.approvedAt,
    step: "human-approval",
    detail: "Outreach draft and route approved for CRM synchronization. Approval does not send a message.",
    ok: true
  });
  return lead;
}

export function rejectLead(input: Lead): Lead {
  const lead = structuredClone(input);
  requirePending(lead, "reject");
  lead.approvalStatus = "rejected";
  lead.rejectedAt = new Date().toISOString();
  lead.status = "rejected";
  lead.audit.push({
    at: lead.rejectedAt,
    step: "human-approval",
    detail: "Outreach draft rejected. CRM sync was not performed, and no message was sent.",
    ok: true
  });
  return lead;
}

export const demoLeads: Lead[] = [
  {
    id: "lead_001",
    firstName: "Maya",
    lastName: "Chen",
    email: "maya@northstarcloud.ai",
    title: "VP Sales",
    company: "Northstar Cloud",
    domain: "northstarcloud.ai",
    country: "Canada",
    source: "Simulated webhook",
    status: "new",
    approvalStatus: "not_required",
    audit: []
  },
  {
    id: "lead_002",
    firstName: "Jon",
    lastName: "Bell",
    email: "jon@lakeshorelegal.ca",
    title: "Operations Manager",
    company: "Lakeshore Legal",
    domain: "lakeshorelegal.ca",
    country: "Canada",
    source: "Demo seed",
    status: "new",
    approvalStatus: "not_required",
    audit: []
  },
  {
    id: "lead_003",
    firstName: "Priya",
    lastName: "Rao",
    email: "priya@vectorlabs.io",
    title: "Director of Growth",
    company: "Vector Labs",
    domain: "vectorlabs.io",
    country: "United States",
    source: "Demo seed",
    status: "new",
    approvalStatus: "not_required",
    audit: []
  }
];

export interface QualificationEvalCase {
  id: string;
  label: string;
  expected: LeadPriority;
  lead: Lead;
}

export const qualificationEvalCases: QualificationEvalCase[] = [
  {
    id: "eval_01",
    label: "Enterprise SaaS VP",
    expected: "high",
    lead: { id:"e1", firstName:"Ava", lastName:"Stone", email:"ava@atlascloud.ai", title:"VP Sales", company:"Atlas Cloud", domain:"atlascloud.ai", country:"Canada", source:"eval", status:"new", approvalStatus:"not_required", audit:[] }
  },
  {
    id: "eval_02",
    label: "Series B growth director",
    expected: "high",
    lead: { id:"e2", firstName:"Ben", lastName:"Fox", email:"ben@orbitlabs.io", title:"Director of Growth", company:"Orbit Labs", domain:"orbitlabs.io", country:"United States", source:"eval", status:"new", approvalStatus:"not_required", audit:[] }
  },
  {
    id: "eval_03",
    label: "Small business founder",
    expected: "medium",
    lead: { id:"e3", firstName:"Cara", lastName:"Lee", email:"cara@smallco.ca", title:"Founder", company:"SmallCo", domain:"smallco.ca", country:"Canada", source:"eval", status:"new", approvalStatus:"not_required", audit:[] }
  },
  {
    id: "eval_04",
    label: "Professional services ops",
    expected: "low",
    lead: { id:"e4", firstName:"Dev", lastName:"Singh", email:"dev@agency.ca", title:"Operations Manager", company:"Agency", domain:"agency.ca", country:"Canada", source:"eval", status:"new", approvalStatus:"not_required", audit:[] }
  },
  {
    id: "eval_05",
    label: "Enterprise technical buyer",
    expected: "high",
    lead: { id:"e5", firstName:"Ella", lastName:"Ray", email:"ella@matrixsystems.ai", title:"Head of Revenue Operations", company:"Matrix Systems AI", domain:"matrixsystems.ai", country:"United States", source:"eval", status:"new", approvalStatus:"not_required", audit:[] }
  },
  {
    id: "eval_06",
    label: "Small non-target contributor",
    expected: "low",
    lead: { id:"e6", firstName:"Finn", lastName:"Cole", email:"finn@localstudio.ca", title:"Coordinator", company:"Local Studio", domain:"localstudio.ca", country:"Canada", source:"eval", status:"new", approvalStatus:"not_required", audit:[] }
  }
];
