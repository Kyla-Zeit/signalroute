import OpenAI from "openai";
import type { AgentToolbox, AiProvider, Lead, ResearchResult } from "@signalroute/core";

const tools = [
  {
    type: "function" as const,
    name: "get_company_snapshot",
    description: "Get the known company profile for the current lead.",
    strict: true,
    parameters: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    type: "function" as const,
    name: "get_buying_signals",
    description: "Get the buying signals discovered for the current account.",
    strict: true,
    parameters: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    type: "function" as const,
    name: "calculate_lead_score",
    description: "Get the deterministic lead score, priority, and scoring reasons.",
    strict: true,
    parameters: { type: "object", properties: {}, additionalProperties: false }
  }
];

export class OpenAiProvider implements AiProvider {
  private client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  async research(lead: Lead, toolbox: AgentToolbox): Promise<ResearchResult> {
    const model = process.env.OPENAI_MODEL || "gpt-5-mini";
    let response = await this.client.responses.create({
      model,
      tools,
      input: `You are a GTM research assistant. Use the provided tools before drafting.
Use only tool results and these lead facts: ${JSON.stringify({
        firstName: lead.firstName,
        title: lead.title,
        company: lead.company
      })}
Return JSON only with keys summary, outreach, rationale. rationale must be an array of strings.`
    });

    for (let round = 0; round < 4; round++) {
      const calls = response.output.filter((item: any) => item.type === "function_call") as any[];
      if (!calls.length) break;

      const outputs = calls.map(call => {
        let result: unknown;
        if (call.name === "get_company_snapshot") result = toolbox.getCompanySnapshot();
        else if (call.name === "get_buying_signals") result = toolbox.getBuyingSignals();
        else if (call.name === "calculate_lead_score") result = toolbox.calculateLeadScore();
        else result = { error: `Unknown tool: ${call.name}` };

        return {
          type: "function_call_output" as const,
          call_id: call.call_id,
          output: JSON.stringify(result)
        };
      });

      response = await this.client.responses.create({
        model,
        tools,
        previous_response_id: response.id,
        input: outputs
      });
    }

    const fallbackScore = toolbox.calculateLeadScore();
    const raw = response.output_text.trim().replace(/^```json\s*/i, "").replace(/```$/, "");
    let parsed: Partial<ResearchResult> = {};
    try {
      parsed = JSON.parse(raw) as Partial<ResearchResult>;
    } catch {
      // Keep the workflow reliable if a model returns non-JSON output.
    }

    return {
      summary: parsed.summary || `${lead.company} matched the target profile.`,
      outreach: parsed.outreach || `Hi ${lead.firstName}, I noticed ${lead.company} is growing.`,
      rationale: Array.isArray(parsed.rationale) ? parsed.rationale : fallbackScore.reasons
    };
  }
}
