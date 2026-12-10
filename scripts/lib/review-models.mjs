const CLAUDE_LABELS = new Map([
  ["model:haiku", "claude-haiku-5-5"],
  ["model:opus", "claude-opus-5-5"],
  ["model:sonnet", "claude-sonnet-5-5"],
]);

// Standard API rates in USD per million tokens. A priced model is required to enforce the budget.
export const OPENAI_RATES = new Map([
  ["gpt-5.4-mini", { input: 0.75, cached: 0.075, output: 4.5 }],
  ["gpt-5.4", { input: 2.5, cached: 0.25, output: 15 }],
]);
const OPENAI_LABELS = new Map([...OPENAI_RATES.keys()].map((model) => [`model:${model}`, model]));

export function reviewModel(reviewer, env) {
  const claude = reviewer === "claude";
  const labels = claude ? CLAUDE_LABELS : OPENAI_LABELS;
  const configured = claude ? env.REVIEW_MODEL || "claude-sonnet-5-5" : env.REVIEW_MODEL_2 || "gpt-5.4-mini";
  const overrides = new Set(JSON.parse(env.REVIEW_LABELS || "[]").flatMap((label) => labels.has(label) ? [labels.get(label)] : []));
  return overrides.size === 1 ? overrides.values().next().value : configured;
}
