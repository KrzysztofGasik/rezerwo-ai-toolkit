#!/usr/bin/env node
// Eval skilla: każdy przypadek z evals/cases.yaml uruchamiany dwa razy (ze skillem i bez),
// ocena checkami (deterministycznie) i sędzią (rubric, ślepa ocena A/B).
// Użycie: node scripts/run-eval.mjs <katalog-skilla> [--json wynik.json] [--case id] [--raw katalog]
// Zmienne: EVAL_MODEL (claude-sonnet-5-5), EVAL_JUDGE_MODEL (claude-haiku-5-5),
//          EVAL_CASE_BUDGET_USD (0.5 na przebieg), EVAL_BUDGET_USD (2 na całość)
import { readFileSync, writeFileSync, rmSync, existsSync, mkdirSync, cpSync } from "node:fs";
import { join, basename, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { runClaude } from "./lib/claude.mjs";
import { loadCases } from "./lib/skill.mjs";
import { makeWorkDir, writeAgentSettings, cleanup } from "./lib/sandbox.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = process.env.EVAL_MODEL || "claude-sonnet-5-5";
const JUDGE_MODEL = process.env.EVAL_JUDGE_MODEL || "claude-haiku-5-5";
const CASE_BUDGET = Number(process.env.EVAL_CASE_BUDGET_USD || 0.5);
const TOTAL_BUDGET = Number(process.env.EVAL_BUDGET_USD || 2);
const AGENT_TOOLS = ["Skill", "Read", "Grep", "Glob", "Write", "Edit"];

const args = process.argv.slice(2);
const opt = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args.splice(i, 2)[1] : null; };
const jsonOut = opt("--json");
const onlyCase = opt("--case");
const rawDir = opt("--raw");
const fixturesRoot = resolve(opt("--fixtures") || join(ROOT, "fixtures"));
const skillDir = args[0] && resolve(args[0]);
if (!skillDir) {
  console.error("Użycie: node scripts/run-eval.mjs <katalog-skilla> [--json wynik.json] [--case id] [--raw katalog]");
  process.exit(2);
}
const skillName = basename(skillDir);

let spent = 0;

/** Kopia fixture'a z nałożoną łatką; łatka zostaje jako changes.diff, katalog patches/ znika. */
function prepareWorkspace(c, withSkill) {
  const fixtureDir = join(fixturesRoot, c.fixture);
  if (!existsSync(fixtureDir)) throw new Error(`Brak fixture ${c.fixture}`);
  const work = makeWorkDir(`eval-${skillName}-${c.id}-${withSkill ? "with" : "without"}`);
  cpSync(fixtureDir, work, { recursive: true });
  if (c.setup) {
    const patch = join(fixtureDir, "patches", `${c.setup}.patch`);
    if (!existsSync(patch)) throw new Error(`Brak łatki ${c.setup} w fixture ${c.fixture}`);
    execFileSync("git", ["apply", patch], { cwd: work, stdio: "pipe" });
    writeFileSync(join(work, "changes.diff"), readFileSync(patch, "utf8"));
  }
  rmSync(join(work, "patches"), { recursive: true, force: true });
  rmSync(join(work, ".claude"), { recursive: true, force: true });
  writeAgentSettings(work);
  if (withSkill) {
    const dest = join(work, ".claude", "skills", skillName);
    mkdirSync(dest, { recursive: true });
    // Bez evals/: model nie może zobaczyć rubryki, według której jest oceniany.
    cpSync(skillDir, dest, { recursive: true, filter: (src) => !src.startsWith(join(skillDir, "evals")) && basename(src) !== ".claude" });
  }
  return work;
}

function runChecks(text, checks = []) {
  return checks.map((ch) => {
    let passed = false;
    switch (ch.type) {
      case "contains": passed = text.includes(ch.value); break;
      case "not_contains": passed = !text.includes(ch.value); break;
      case "regex": passed = new RegExp(ch.value, ch.flags || "").test(text); break;
      case "max_chars": passed = text.length > 0 && text.length <= ch.value; break;
    }
    return { type: ch.type, description: ch.description ?? `${ch.type}: ${ch.value}`, passed };
  });
}

async function runVariant(c, withSkill) {
  const work = prepareWorkspace(c, withSkill);
  const run = await runClaude({
    prompt: c.prompt,
    cwd: work,
    model: MODEL,
    allowedTools: AGENT_TOOLS,
    maxBudgetUsd: CASE_BUDGET,
  });
  cleanup(work);
  spent += run.costUsd;
  const invoked = run.skillsInvoked.some((s) => s === skillName || s.endsWith(`:${skillName}`));
  return { run, invoked };
}

async function judge(c, textWith, textWithout) {
  // Losowa kolejność, żeby sędzia nie wiedział, który wariant jest ze skillem.
  const withIsA = Math.random() < 0.5;
  const A = withIsA ? textWith : textWithout;
  const B = withIsA ? textWithout : textWith;
  const criteria = c.rubric.map((r, i) => `${i + 1}. ${r}`).join("\n");
  const prompt = [
    readFileSync(join(ROOT, "prompts/judge.md"), "utf8"),
    `\n## Zadanie\n${c.prompt}`,
    `\n## Kryteria\n${criteria}`,
    `\n## Odpowiedź A\n<<<A\n${A || "(pusta odpowiedź)"}\nA>>>`,
    `\n## Odpowiedź B\n<<<B\n${B || "(pusta odpowiedź)"}\nB>>>`,
  ].join("\n");
  const work = makeWorkDir(`judge-${skillName}-${c.id}`);
  writeAgentSettings(work);
  const run = await runClaude({
    prompt,
    cwd: work,
    model: JUDGE_MODEL,
    allowedTools: [],
    maxBudgetUsd: 0.2,
    jsonSchema: JSON.parse(readFileSync(join(ROOT, "schemas/judge-verdict.json"), "utf8")),
    timeoutMs: 120_000,
  });
  cleanup(work);
  spent += run.costUsd;
  const sum = (arr) => (arr ?? []).reduce((s, x) => s + Math.max(0, Math.min(2, x.points)), 0);
  const v = run.structured;
  return {
    ok: Boolean(v),
    costUsd: run.costUsd,
    with: v ? sum(withIsA ? v.A : v.B) : 0,
    without: v ? sum(withIsA ? v.B : v.A) : 0,
    details: v ? { with: withIsA ? v.A : v.B, without: withIsA ? v.B : v.A } : null,
  };
}

function variantMetrics(run, checks, rubricPoints, rubricMax, invoked) {
  const passed = checks.filter((c) => c.passed).length;
  return {
    checksPassed: passed,
    checksTotal: checks.length,
    rubricPoints,
    rubricMax,
    score: passed + rubricPoints,
    costUsd: round(run.costUsd),
    durationMs: run.durationMs,
    numTurns: run.numTurns,
    inputTokens: (run.usage?.input_tokens ?? 0) + (run.usage?.cache_read_input_tokens ?? 0) + (run.usage?.cache_creation_input_tokens ?? 0),
    outputTokens: run.usage?.output_tokens ?? 0,
    skillInvoked: invoked,
    isError: run.isError,
    errorSubtype: run.isError ? run.subtype : null,
  };
}

const round = (n) => Math.round(n * 10000) / 10000;

// --- przebieg ---
const { cases: allCases, error } = loadCases(skillDir);
if (error) {
  console.error(`✖ ${skillName}: ${error}`);
  process.exit(2);
}
const cases = onlyCase ? allCases.filter((c) => c.id === onlyCase) : allCases;
const results = [];
let budgetExceeded = false;

for (const c of cases) {
  if (spent >= TOTAL_BUDGET) {
    budgetExceeded = true;
    results.push({ id: c.id, status: "skipped_budget" });
    console.log(`⏭ ${c.id}: pominięty – wyczerpany budżet ${TOTAL_BUDGET} USD`);
    continue;
  }
  process.stdout.write(`… ${c.id}: ze skillem`);
  const w = await runVariant(c, true);
  process.stdout.write(", bez skilla");
  const wo = await runVariant(c, false);
  const checksWith = runChecks(w.run.result, c.checks);
  const checksWithout = runChecks(wo.run.result, c.checks);
  const rubricMax = c.rubric.length * 2;

  let status = "ok";
  if (w.run.isError || wo.run.isError) status = "error";
  else if (!w.invoked) status = "skill_not_invoked";

  let j = { ok: false, costUsd: 0, with: 0, without: 0, details: null };
  if (status === "ok") {
    process.stdout.write(", sędzia");
    j = await judge(c, w.run.result, wo.run.result);
    if (!j.ok) status = "error";
  }
  process.stdout.write("\n");

  const entry = {
    id: c.id,
    status,
    checks: { with: checksWith, without: checksWithout },
    with: variantMetrics(w.run, checksWith, j.with, rubricMax, w.invoked),
    without: variantMetrics(wo.run, checksWithout, j.without, rubricMax, wo.invoked),
    judgeCostUsd: round(j.costUsd),
    judge: j.details,
  };
  results.push(entry);
  const icon = { ok: "✔", skill_not_invoked: "⚠", error: "✖" }[status];
  console.log(`${icon} ${c.id}: ${status} | ze skillem ${entry.with.score}/${entry.with.checksTotal + rubricMax} ($${entry.with.costUsd}) | bez ${entry.without.score}/${entry.without.checksTotal + rubricMax} ($${entry.without.costUsd})`);

  if (rawDir) {
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, `${skillName}--${c.id}--with.md`), w.run.result);
    writeFileSync(join(rawDir, `${skillName}--${c.id}--without.md`), wo.run.result);
  }
}

const scored = results.filter((r) => r.status === "ok");
const summary = {
  skill: skillName,
  model: MODEL,
  judgeModel: JUDGE_MODEL,
  costUsd: round(spent),
  budgetUsd: TOTAL_BUDGET,
  budgetExceeded,
  scoreWith: scored.reduce((s, r) => s + r.with.score, 0),
  scoreWithout: scored.reduce((s, r) => s + r.without.score, 0),
  scoreMax: scored.reduce((s, r) => s + r.with.checksTotal + r.with.rubricMax, 0),
  cases: results,
};
console.log(`Σ ${skillName}: ze skillem ${summary.scoreWith}/${summary.scoreMax}, bez ${summary.scoreWithout}/${summary.scoreMax}, koszt $${summary.costUsd}`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(summary, null, 2) + "\n");
