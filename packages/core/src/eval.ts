import { processLead, qualificationEvalCases } from "./index.js";

let correct = 0;
for (const item of qualificationEvalCases) {
  const result = await processLead(item.lead);
  const ok = result.priority === item.expected;
  if (ok) correct++;
  console.log(`${ok ? "✓" : "✗"} ${item.label}: expected ${item.expected}, got ${result.priority} (${result.score})`);
}
console.log(`\nAccuracy: ${correct}/${qualificationEvalCases.length} (${Math.round(correct / qualificationEvalCases.length * 100)}%)`);
