#!/usr/bin/env node
// Review agentem w PR-ze z kodem aplikacji albo planem (workflow app-check).
//   --kind plan: rez-plan-review na każdym zmienionym planie .plans/<ID>.md
//   --kind impl: rez-implementation-review na diffie PR-a, z planem i ticketem
// Skill pochodzi z tego checkoutu skryptów (baza PR-a), nigdy z PR-a.
// Claude ma tylko Read/Grep/Glob, OpenAI tylko odczyt plików z tej samej kopii PR-a.
//
// Użycie: node scripts/agent-review.mjs --kind plan|impl --repo <checkout-pr> --base SHA --head SHA --json wynik.json
// Zmienne: REVIEW_MODEL, REVIEW_MODEL_2, REVIEW_LABELS, REVIEW_BUDGET_USD, PR_TITLE, HEAD_REF.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, lstatSync, cpSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { runClaude } from "./lib/claude.mjs";
import { reviewNameAllowed, runCopilot } from "./lib/copilot-review.mjs";
import { reviewModel } from "./lib/review-models.mjs";
import { parseSkillFile } from "./lib/skill.mjs";
import { makeWorkDir, writeAgentSettings, cleanup, workRoot, denyRules } from "./lib/sandbox.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BUDGET = Number(process.env.REVIEW_BUDGET_USD || 0.5);
const TIMEOUT_MS = 600_000;
const MAX_DIFF_CHARS = 150_000;
const SKILLS = { plan: "rez-plan-review", impl: "rez-implementation-review" };
const TICKET_RE = /\b([A-Z]{2,6}-\d{1,5}|Z\d{2})\b/i;
// Tylko plany ticketów (REZ-101.md, T-201.md, Z01.md); bez README.md, -review.md itp.
const PLAN_RE = /^\.plans\/([A-Za-z]{1,6}-?\d{1,5})\.md$/;

const args = process.argv.slice(2);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const kind = opt("--kind");
const reviewer = opt("--reviewer") || "claude";
const repo = opt("--repo") && resolve(opt("--repo"));
const base = opt("--base");
const head = opt("--head") || "HEAD";
const jsonOut = opt("--json");
if (!SKILLS[kind] || !["claude", "openai"].includes(reviewer) || !repo || !base || !Number.isFinite(BUDGET) || BUDGET <= 0) {
  console.error("Użycie: node scripts/agent-review.mjs --kind plan|impl [--reviewer claude|openai] --repo <checkout> --base SHA [--head SHA] [--json wynik.json]; REVIEW_BUDGET_USD musi być dodatni.");
  process.exit(2);
}
const model = reviewModel(reviewer, process.env);
const token = process.env.COPILOT_GITHUB_TOKEN;
const skip = reviewer === "openai" && !token;

const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const changed = git("diff", "--name-only", `${base}...${head}`).split("\n").filter(Boolean);

/** Kopia checkoutu PR-a (bez .git, node_modules i dowiązań), bez konfiguracji agenta z PR-a.
 *  Kopiujemy pliki, a nie `git archive`, żeby `export-ignore` z .gitattributes PR-a niczego nie ukrył. */
function prepareWorkspace(label) {
  const work = makeWorkDir(`review-${kind}-${label.replace(/[^A-Za-z0-9-]/g, "_")}`);
  cpSync(repo, work, { recursive: true, filter: (src) => {
    const path = relative(repo, src);
    return (kind !== "impl" || path !== "changes.diff") && path.split("/").every(reviewNameAllowed) && !lstatSync(src).isSymbolicLink();
  } });
  writeAgentSettings(work);
  return work;
}

function findTicket(work, id) {
  if (!id) return null;
  const stack = [work];
  while (stack.length) {
    const dir = stack.pop();
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".git" || name === ".plans") continue;
      const p = join(dir, name);
      const st = lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) stack.push(p);
      else if (name === `${id}.md`) return relative(work, p);
    }
  }
  return null;
}

/** Treść skilla i instrukcje CI pochodzą z bazy PR-a. */
function reviewInstructions(skill) {
  const { body } = parseSkillFile(readFileSync(join(ROOT, "plugins/rezerwo-skills/skills", skill, "SKILL.md"), "utf8"));
  return `# Review instructions (${skill})\n\n${body}\n\n${readFileSync(join(ROOT, "prompts/agent-review-ci.md"), "utf8")}`;
}

function skillPromptFile(skill, instructions) {
  const dir = join(workRoot(), "prompts");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${skill}-${process.pid}.md`);
  writeFileSync(file, instructions);
  return file;
}

async function review({ label, ticket, prompt, prepare }) {
  const artifact = { kind: `${kind}-review`, skill: SKILLS[kind], target: label, ticket: ticket ?? null, reviewer, model };
  if (skip) return {
    ...artifact, verdict: "skipped", summary: "skipped: missing COPILOT_GITHUB_TOKEN", findings: [], findingsBySeverity: {},
    costUsd: null, durationMs: 0, numTurns: 0, inputTokens: 0, outputTokens: 0,
  };
  const work = prepareWorkspace(label);
  let run, ticketPath;
  try {
    prepare?.(work);
    ticketPath = findTicket(work, ticket);
    const options = { prompt: prompt(ticketPath), cwd: work, model, maxBudgetUsd: BUDGET, jsonSchema, timeoutMs: TIMEOUT_MS };
    run = reviewer === "openai"
      ? await runCopilot({ ...options, token, instructions })
      : await runClaude({
        ...options,
        allowedTools: ["Read", "Grep", "Glob"],
        bare: true,
        appendSystemPromptFile: systemFile,
        settings: { permissions: { deny: denyRules() } },
      });
  } finally {
    cleanup(work);
  }
  const v = run.structured;
  const findings = v?.findings ?? [];
  const bySeverity = {};
  for (const f of findings) bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
  return {
    ...artifact,
    ticketFound: Boolean(ticketPath),
    verdict: v?.verdict ?? "error",
    summary: v?.summary ?? `Review nie zwróciło werdyktu (${run.subtype})`,
    findings,
    findingsBySeverity: bySeverity,
    model: run.model ?? model,
    costUsd: run.costUsd,
    durationMs: run.durationMs,
    premiumRequests: run.premiumRequests,
    aiCredits: run.aiCredits,
    numTurns: run.numTurns,
    inputTokens: run.inputTokens ?? ((run.usage?.input_tokens ?? 0) + (run.usage?.cache_read_input_tokens ?? 0) + (run.usage?.cache_creation_input_tokens ?? 0)),
    outputTokens: run.outputTokens ?? run.usage?.output_tokens ?? 0,
  };
}

const instructions = skip ? null : reviewInstructions(SKILLS[kind]);
const jsonSchema = skip ? null : JSON.parse(readFileSync(join(ROOT, "schemas/review-verdict.json"), "utf8"));
const systemFile = reviewer === "claude" ? skillPromptFile(SKILLS[kind], instructions) : null;
const results = [];

const planIds = changed.map((f) => f.match(PLAN_RE)?.[1]).filter(Boolean);

if (kind === "plan") {
  for (const id of [...new Set(planIds)]) {
    if (!existsSync(join(repo, ".plans", `${id}.md`))) continue; // plan usunięty w PR-ze
    results.push(await review({
      label: `.plans/${id}.md`,
      ticket: id,
      prompt: (t) => `Review the plan .plans/${id}.md for ticket ${id}. ${t ? `Ticket: ${t}.` : "The ticket file was not found – review the plan without it and say so."}`,
    }));
  }
} else {
  const ticket = (planIds[0] ?? (process.env.HEAD_REF || "").match(TICKET_RE)?.[1] ?? (process.env.PR_TITLE || "").match(TICKET_RE)?.[1])?.toUpperCase() ?? null;
  // --text --no-textconv: .gitattributes z PR-a nie może zamienić zmian w „Binary files differ”.
  let diff = skip ? "" : git("-c", "core.attributesFile=/dev/null", "diff", "--no-color", "--text", "--no-ext-diff", "--no-textconv",
    `${base}...${head}`, "--", ".", ":(exclude,glob)**/.env", ":(exclude,glob)**/.env.*");
  const truncated = diff.length > MAX_DIFF_CHARS;
  if (truncated) diff = diff.slice(0, MAX_DIFF_CHARS) + "\n... (diff obcięty)\n";
  results.push(await review({
    label: "diff",
    ticket,
    prepare: (work) => writeFileSync(join(work, "changes.diff"), diff),
    prompt: (t) => [
      `Review the implementation${ticket ? ` of ticket ${ticket}` : ""}. The pull request changes are in changes.diff${truncated ? " (truncated – review the visible part)" : ""}.`,
      ticket && existsSync(join(repo, ".plans", `${ticket}.md`)) ? `Plan: .plans/${ticket}.md.` : "No plan found in .plans/.",
      t ? `Ticket: ${t}.` : "No ticket file found.",
    ].join(" "),
  }));
}
if (systemFile) rmSync(systemFile, { force: true });

for (const r of results) {
  if (r.verdict === "skipped") console.log(`${r.kind} ${r.target}: ${r.summary}`);
  else {
    const cost = r.costUsd == null ? "brak kosztu" : `$${r.costUsd.toFixed(4)}`;
    console.log(`${r.kind} ${r.target}: ${r.verdict} - ${r.findings.length} uwag (${cost}, ${(r.durationMs / 1000).toFixed(1)} s)`);
  }
}
if (!results.length) console.log(`Brak celów dla ${kind}-review.`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ results }, null, 2) + "\n");
