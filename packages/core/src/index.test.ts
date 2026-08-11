import { describe, expect, it } from "vitest";
import {
  approveLead,
  demoLeads,
  editOutreach,
  processLead,
  qualificationEvalCases,
  rejectLead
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

  it("supports editing AI outreach before approval", async () => {
    const processed = await processLead(demoLeads[0]);
    const edited = editOutreach(processed, "Human-edited outreach");
    expect(edited.outreach).toBe("Human-edited outreach");
    expect(edited.audit.at(-1)?.step).toBe("human-edit");
  });

  it("supports rejecting AI outreach without CRM sync", async () => {
    const processed = await processLead(demoLeads[0]);
    const rejected = rejectLead(processed);
    expect(rejected.approvalStatus).toBe("rejected");
    expect(rejected.status).toBe("rejected");
  });

  it("passes the qualification eval set", async () => {
    for (const item of qualificationEvalCases) {
      const result = await processLead(item.lead);
      expect(result.priority, item.label).toBe(item.expected);
    }
  });
});
