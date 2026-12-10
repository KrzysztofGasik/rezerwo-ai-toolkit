const CLAUDE_LABELS = new Map([
  ["model:haiku", "claude-haiku-5-5"],
  ["model:opus", "claude-opus-5-5"],
  ["model:sonnet", "claude-sonnet-5-5"],
]);

const OPENAI_LABELS = new Map([
  ["model:gpt-5.3-codex", "gpt-5.3-codex"],
  ["model:gpt-5.4", "gpt-5.4"],
]);

export function reviewModel(reviewer, env) {
  const claude = reviewer === "claude";
  const labels = claude ? CLAUDE_LABELS : OPENAI_LABELS;
  const configured = claude ? env.REVIEW_MODEL || "claude-sonnet-5-5" : env.REVIEW_MODEL_2 || "gpt-5.3-codex";
  const overrides = new Set(JSON.parse(env.REVIEW_LABELS || "[]").flatMap((label) => labels.has(label) ? [labels.get(label)] : []));
  return overrides.size === 1 ? overrides.values().next().value : configured;
}
