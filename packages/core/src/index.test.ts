import { describe, expect, it } from "vitest";
import {
  approveLead,
  demoLeads,
  editOutreach,
  processLead,
  qualificationEvalCases,
  rejectLead,
  scoreLead
} from "./index.js";

describe("SignalRoute GTM workflow", () => {
  it("scores and routes an enterprise SaaS decision-maker", async () => {
    const result = await processLead(demoLeads[0]);
    expect(result.priority).toBe("high");
    expect(result.route).toBe("Enterprise / North America");
    expect(result.status).toBe("awaiting_approval");
    expect(result.approvalStatus).toBe("pending");
    expect(result.agentTrace?.map(item => item.tool)).toEqual([
      "getCompanySnapshot",
      "getBuyingSignals",
      "calculateLeadScore"
    ]);
  });

  it("requires human approval before CRM sync", async () => {
    const processed = await processLead(demoLeads[0]);
    const approved = approveLead(processed);
    expect(approved.approvalStatus).toBe("approved");
    expect(approved.status).toBe("approved");
  });

  it("supports editing the outreach draft before approval", async () => {
    const processed = await processLead(demoLeads[0]);
    const edited = editOutreach(processed, "Human-edited outreach");
    expect(edited.outreach).toBe("Human-edited outreach");
    expect(edited.audit.at(-1)?.step).toBe("human-edit");
  });

  it("supports rejecting the outreach draft without CRM sync", async () => {
    const processed = await processLead(demoLeads[0]);
    const rejected = rejectLead(processed);
    expect(rejected.approvalStatus).toBe("rejected");
    expect(rejected.status).toBe("rejected");
  });


  it("does not treat Australia as a target geography", () => {
    const scored = scoreLead({ ...demoLeads[0], country: "Australia", employeeCount: 420, industry: "B2B SaaS", signals: ["a", "b"] });
    expect(scored.reasons).not.toContain("Target geography");
    const canadian = scoreLead({ ...demoLeads[0], country: "Canada", employeeCount: 420, industry: "B2B SaaS", signals: ["a", "b"] });
    expect(canadian.reasons).toContain("Target geography");
  });

  it("refuses decisions and edits outside human review", async () => {
    expect(() => approveLead(demoLeads[0])).toThrow(/not awaiting review/);
    expect(() => rejectLead(demoLeads[0])).toThrow(/not awaiting review/);
    const processed = await processLead(demoLeads[0]);
    const approved = approveLead(processed);
    expect(() => approveLead(approved)).toThrow(/not awaiting review/);
    expect(() => editOutreach(approved, "too late")).toThrow(/not awaiting review/);
    const rejected = rejectLead(processed);
    expect(() => rejectLead(rejected)).toThrow(/not awaiting review/);
  });

  it("passes the qualification eval set", async () => {
    for (const item of qualificationEvalCases) {
      const result = await processLead(item.lead);
      expect(result.priority, item.label).toBe(item.expected);
    }
  });
});
