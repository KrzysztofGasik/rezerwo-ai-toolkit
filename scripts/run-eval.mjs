#!/usr/bin/env node
// Eval skilla: każdy przypadek z evals/cases.yaml uruchamiany w dwóch wariantach,
// ocena checkami (deterministycznie) i sędzią (rubryka, ślepa ocena A/B).
//
// Warianty:
//   candidate – oceniany skill (wersja z PR-a)
//   baseline  – ten sam skill w wersji z bazy PR-a (--baseline <katalog>): „przed” kontra „po”
//   without   – bez skilla, gdy nie ma wersji bazowej (nowy skill)
//
// Użycie: node scripts/run-eval.mjs <katalog-skilla> [--baseline katalog] [--json wynik.json]
//         [--case id] [--raw katalog] [--fixtures katalog]
// Zmienne: EVAL_MODEL (claude-sonnet-5-5), EVAL_JUDGE_MODEL (claude-haiku-5-5),
//          EVAL_CASE_BUDGET_USD (0.5 na przebieg), EVAL_BUDGET_USD (2 na całość)
import { readFileSync, writeFileSync, rmSync, existsSync, mkdirSync, cpSync, lstatSync, statSync } from "node:fs";
import { join, basename, resolve, dirname, normalize, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { runClaude } from "./lib/claude.mjs";
import YAML from "yaml";
import { loadCases, parseSkillFile } from "./lib/skill.mjs";
import { makeWorkDir, writeAgentSettings, cleanup } from "./lib/sandbox.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = process.env.EVAL_MODEL || "claude-sonnet-5-5";
const JUDGE_MODEL = process.env.EVAL_JUDGE_MODEL || "claude-haiku-5-5";
const CASE_BUDGET = Number(process.env.EVAL_CASE_BUDGET_USD || 0.5);
const TOTAL_BUDGET = Number(process.env.EVAL_BUDGET_USD || 2);
// Zapis i edycja tylko w katalogu roboczym (./** względem cwd). Bez ścieżki agent mógłby pisać
// poza kopią fixture'a – w CI np. do checkoutu ze skryptami, które ten sam job uruchamia dalej.
const AGENT_TOOLS = ["Skill", "Read", "Grep", "Glob", "Write(./**)", "Edit(./**)"];
const DIFF_OUTPUT = "@diff";

const args = process.argv.slice(2);
const opt = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args.splice(i, 2)[1] : null; };
const jsonOut = opt("--json");
const onlyCase = opt("--case");
const rawDir = opt("--raw");
const baselineArg = opt("--baseline");
const fixturesRoot = resolve(opt("--fixtures") || join(ROOT, "fixtures"));
const skillDir = args[0] && resolve(args[0]);
if (!skillDir) {
  console.error("Użycie: node scripts/run-eval.mjs <katalog-skilla> [--baseline katalog] [--json wynik.json] [--case id] [--raw katalog]");
  process.exit(2);
}
const skillName = basename(skillDir);
const baselineDir = baselineArg && existsSync(join(resolve(baselineArg), "SKILL.md")) ? resolve(baselineArg) : null;
const MODE = baselineDir ? "baseline" : "without";

let spent = 0;

/** Bezpieczna ścieżka wyniku względem katalogu roboczego (bez .. i ścieżek bezwzględnych). */
function outputPath(work, output) {
  const rel = normalize(output);
  if (isAbsolute(rel) || rel.startsWith("..")) throw new Error(`Niedozwolona ścieżka output: ${output}`);
  return join(work, rel);
}

// Repozytorium git dla @diff trzymamy poza katalogiem agenta (agent nie może podmienić .git/config),
// a git uruchamiamy bez sekretów w środowisku i bez hooków ani fsmonitora.
const gitDirs = new Map();
const GIT_ENV = { PATH: process.env.PATH, HOME: "/nonexistent", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
const git = (work, ...a) => execFileSync("git", [
  "-c", "user.name=eval", "-c", "user.email=eval@example.com", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null",
  "-c", "core.attributesFile=/dev/null",
  `--git-dir=${gitDirs.get(work)}`, `--work-tree=${work}`, ...a,
], { cwd: work, stdio: "pipe", encoding: "utf8", env: GIT_ENV, maxBuffer: 64 * 1024 * 1024 });
const noSymlinks = (src) => !lstatSync(src).isSymbolicLink();
// Skille pomocnicze (with_skills) zawsze z tego checkoutu skryptów – w CI to baza PR-a, nie PR.
const PLUGIN_SKILLS = join(ROOT, "plugins", "rezerwo-skills", "skills");

/** Kopiuje skill do .claude/skills/ bez evals/ (model nie widzi rubryki) i bez dowiązań. */
function installSkill(work, name, sourceDir) {
  const dest = join(work, ".claude", "skills", name);
  mkdirSync(dest, { recursive: true });
  cpSync(sourceDir, dest, { recursive: true, filter: (src) => noSymlinks(src) && !src.startsWith(join(sourceDir, "evals")) && basename(src) !== ".claude" });
}

/** Kopia fixture'a z nałożoną łatką; łatka zostaje jako changes.diff, katalog patches/ znika. */
function prepareWorkspace(c, variant, sourceDir) {
  const fixtureDir = join(fixturesRoot, c.fixture);
  if (!existsSync(fixtureDir)) throw new Error(`Brak fixture ${c.fixture}`);
  const work = makeWorkDir(`eval-${skillName}-${c.id}-${variant}`);
  cpSync(fixtureDir, work, { recursive: true, filter: noSymlinks });
  if (c.setup) {
    const patch = join(fixtureDir, "patches", `${c.setup}.patch`);
    if (!existsSync(patch)) throw new Error(`Brak łatki ${c.setup} w fixture ${c.fixture}`);
    execFileSync("git", ["apply", patch], { cwd: work, stdio: "pipe" });
    writeFileSync(join(work, "changes.diff"), readFileSync(patch, "utf8"));
  }
  rmSync(join(work, "patches"), { recursive: true, force: true });
  rmSync(join(work, ".claude"), { recursive: true, force: true });
  if (c.output === DIFF_OUTPUT) {
    // Stan wyjściowy jako commit, żeby po przebiegu policzyć diff zmian agenta.
    gitDirs.set(work, makeWorkDir(`git-${skillName}-${c.id}-${variant}`));
    git(work, "init", "-q");
    git(work, "add", "-A");
    git(work, "commit", "-qm", "start");
  }
  writeAgentSettings(work);
  // Skille, których potrzebuje testowany skill (np. ogniwa orkiestratora) – w obu wariantach.
  for (const name of c.with_skills ?? []) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name === skillName) throw new Error(`Niedozwolony with_skills: ${name}`);
    const dir = join(PLUGIN_SKILLS, name);
    if (!existsSync(join(dir, "SKILL.md"))) throw new Error(`Brak skilla ${name} w pluginie`);
    installSkill(work, name, dir);
  }
  if (sourceDir) {
    installSkill(work, skillName, sourceDir);
    if (process.env.PR_DIR) {
      // Ten sam statyczny adapter dla obu wersji. Claude czyta oryginalną treść jako plik danych.
      const dir = join(work, ".claude", "skills", skillName);
      const skill = join(dir, "SKILL.md");
      const { frontmatter: { description }, body } = parseSkillFile(readFileSync(skill, "utf8"));
      writeFileSync(join(dir, ".eval-instructions.md"), body);
      writeFileSync(skill, [
        `---\n${YAML.stringify({ name: skillName, description })}---`,
        `Read and follow .claude/skills/${skillName}/.eval-instructions.md. Resolve its references from the same directory.`,
        "",
      ].join("\n"));
    }
  }
  return work;
}

/** Tekst do oceny: plik wskazany w output, diff zmian albo końcowa odpowiedź modelu. */
function collectOutput(work, c, run) {
  if (!c.output) return run.result;
  if (c.output === DIFF_OUTPUT) {
    try {
      git(work, "add", "-A", "--", ".", ":!.claude");
      return git(work, "diff", "--cached", "--no-color", "--text", "--no-ext-diff", "--no-textconv", "--", ".", ":!.claude");
    } catch { return ""; }
  }
  const p = outputPath(work, c.output);
  return existsSync(p) && statSync(p).isFile() ? readFileSync(p, "utf8") : "";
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

async function runVariant(c, variant, sourceDir) {
  const work = prepareWorkspace(c, variant, sourceDir);
  const run = await runClaude({
    prompt: c.prompt,
    cwd: work,
    model: MODEL,
    allowedTools: AGENT_TOOLS,
    maxBudgetUsd: CASE_BUDGET,
  });
  const text = collectOutput(work, c, run);
  cleanup(work);
  if (gitDirs.has(work)) { cleanup(gitDirs.get(work)); gitDirs.delete(work); }
  spent += run.costUsd;
  const invoked = run.skillsInvoked.some((s) => s === skillName || s.endsWith(`:${skillName}`));
  return { run, invoked, text };
}

async function judge(c, textCandidate, textReference) {
  // Losowa kolejność, żeby sędzia nie wiedział, która odpowiedź jest oceniana.
  const candidateIsA = Math.random() < 0.5;
  const A = candidateIsA ? textCandidate : textReference;
  const B = candidateIsA ? textReference : textCandidate;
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
    bare: true,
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
    candidate: v ? sum(candidateIsA ? v.A : v.B) : 0,
    reference: v ? sum(candidateIsA ? v.B : v.A) : 0,
    details: v ? { candidate: candidateIsA ? v.A : v.B, reference: candidateIsA ? v.B : v.A } : null,
  };
}

function variantMetrics(variant, run, checks, rubricPoints, rubricMax, invoked) {
  const passed = checks.filter((c) => c.passed).length;
  return {
    variant,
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
// Przypadki zmienione w PR-ze też są oceniane, ale raport to zaznacza.
let casesChanged = false;
if (baselineDir) {
  const read = (d) => (existsSync(join(d, "evals", "cases.yaml")) ? readFileSync(join(d, "evals", "cases.yaml"), "utf8") : "");
  casesChanged = read(baselineDir) !== read(skillDir);
}
const cases = onlyCase ? allCases.filter((c) => c.id === onlyCase) : allCases;
const results = [];
let budgetExceeded = false;
const refLabel = MODE === "baseline" ? "przed" : "bez skilla";

for (const c of cases) {
  if (spent >= TOTAL_BUDGET) {
    budgetExceeded = true;
    results.push({ id: c.id, status: "skipped_budget" });
    console.log(`⏭ ${c.id}: pominięty – wyczerpany budżet ${TOTAL_BUDGET} USD`);
    continue;
  }
  process.stdout.write(`… ${c.id}: ${MODE === "baseline" ? "po" : "ze skillem"}`);
  const cand = await runVariant(c, "candidate", skillDir);
  process.stdout.write(`, ${refLabel}`);
  const ref = await runVariant(c, MODE, baselineDir);
  const checksCand = runChecks(cand.text, c.checks);
  const checksRef = runChecks(ref.text, c.checks);
  const rubricMax = c.rubric.length * 2;

  let status = "ok";
  if (cand.run.isError || ref.run.isError) status = "error";
  else if (!cand.invoked) status = "skill_not_invoked";

  let j = { ok: false, costUsd: 0, candidate: 0, reference: 0, details: null };
  if (status === "ok") {
    process.stdout.write(", sędzia");
    j = await judge(c, cand.text, ref.text);
    if (!j.ok) status = "error";
  }
  process.stdout.write("\n");

  const entry = {
    id: c.id,
    status,
    checks: { candidate: checksCand, reference: checksRef },
    candidate: variantMetrics("candidate", cand.run, checksCand, j.candidate, rubricMax, cand.invoked),
    reference: variantMetrics(MODE, ref.run, checksRef, j.reference, rubricMax, ref.invoked),
    judgeCostUsd: round(j.costUsd),
    judge: j.details,
  };
  results.push(entry);
  const icon = { ok: "✔", skill_not_invoked: "⚠", error: "✖" }[status];
  const max = entry.candidate.checksTotal + rubricMax;
  console.log(`${icon} ${c.id}: ${status} | ${MODE === "baseline" ? "po" : "ze skillem"} ${entry.candidate.score}/${max} ($${entry.candidate.costUsd}) | ${refLabel} ${entry.reference.score}/${max} ($${entry.reference.costUsd})`);

  if (rawDir) {
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, `${skillName}--${c.id}--candidate.md`), cand.text);
    writeFileSync(join(rawDir, `${skillName}--${c.id}--${MODE}.md`), ref.text);
  }
}

const scored = results.filter((r) => r.status === "ok");
const summary = {
  skill: skillName,
  mode: MODE,
  casesChanged,
  model: MODEL,
  judgeModel: JUDGE_MODEL,
  costUsd: round(spent),
  budgetUsd: TOTAL_BUDGET,
  budgetExceeded,
  scoreCandidate: scored.reduce((s, r) => s + r.candidate.score, 0),
  scoreReference: scored.reduce((s, r) => s + r.reference.score, 0),
  scoreMax: scored.reduce((s, r) => s + r.candidate.checksTotal + r.candidate.rubricMax, 0),
  costCandidateUsd: round(scored.reduce((s, r) => s + r.candidate.costUsd, 0)),
  costReferenceUsd: round(scored.reduce((s, r) => s + r.reference.costUsd, 0)),
  cases: results,
};
console.log(`Σ ${skillName} (${MODE}): ${MODE === "baseline" ? "po" : "ze skillem"} ${summary.scoreCandidate}/${summary.scoreMax}, ${refLabel} ${summary.scoreReference}/${summary.scoreMax}, koszt $${summary.costUsd}`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(summary, null, 2) + "\n");
