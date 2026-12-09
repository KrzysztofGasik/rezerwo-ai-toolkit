#!/usr/bin/env node
// Review agentem w PR-ze z kodem aplikacji albo planem (workflow app-check).
//   --kind plan: rez-plan-review na każdym zmienionym planie .plans/<ID>.md
//   --kind impl: rez-implementation-review na diffie PR-a, z planem i ticketem
// Skill pochodzi z tego checkoutu skryptów (baza PR-a), nigdy z PR-a.
// Agent: claude -p --bare, tylko Read/Grep/Glob, w kopii PR-a z regułami deny.
//
// Użycie: node scripts/agent-review.mjs --kind plan|impl --repo <checkout-pr> --base SHA --head SHA --json wynik.json
// Zmienne: REVIEW_MODEL (claude-sonnet-5-5), REVIEW_BUDGET_USD (0.5), PR_TITLE, HEAD_REF
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, lstatSync, cpSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { runClaude } from "./lib/claude.mjs";
import { parseSkillFile } from "./lib/skill.mjs";
import { makeWorkDir, writeAgentSettings, cleanup, workRoot, denyRules } from "./lib/sandbox.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = process.env.REVIEW_MODEL || "claude-sonnet-5-5";
const BUDGET = Number(process.env.REVIEW_BUDGET_USD || 0.5);
const MAX_DIFF_CHARS = 150_000;
const SKILLS = { plan: "rez-plan-review", impl: "rez-implementation-review" };
const TICKET_RE = /\b([A-Z]{2,6}-\d{1,5}|Z\d{2})\b/i;
// Tylko plany ticketów (REZ-101.md, T-201.md, Z01.md); bez README.md, -review.md itp.
const PLAN_RE = /^\.plans\/([A-Za-z]{1,6}-?\d{1,5})\.md$/;

const args = process.argv.slice(2);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const kind = opt("--kind");
const repo = opt("--repo") && resolve(opt("--repo"));
const base = opt("--base");
const head = opt("--head") || "HEAD";
const jsonOut = opt("--json");
if (!SKILLS[kind] || !repo || !base) {
  console.error("Użycie: node scripts/agent-review.mjs --kind plan|impl --repo <checkout> --base SHA [--head SHA] [--json wynik.json]");
  process.exit(2);
}

const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const changed = git("diff", "--name-only", `${base}...${head}`).split("\n").filter(Boolean);

/** Kopia checkoutu PR-a (bez .git, node_modules i dowiązań), bez konfiguracji agenta z PR-a.
 *  Kopiujemy pliki, a nie `git archive`, żeby `export-ignore` z .gitattributes PR-a niczego nie ukrył. */
function prepareWorkspace(label) {
  const work = makeWorkDir(`review-${kind}-${label.replace(/[^A-Za-z0-9-]/g, "_")}`);
  cpSync(repo, work, { recursive: true, filter: (src) => {
    const name = src.slice(repo.length + 1).split("/")[0];
    return name !== ".git" && name !== "node_modules" && !lstatSync(src).isSymbolicLink();
  } });
  for (const p of [".claude", ".github", ".mcp.json"]) rmSync(join(work, p), { recursive: true, force: true });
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

/** Treść skilla z bazy jako dodatek do promptu systemowego (plik poza katalogiem roboczym). */
function skillPromptFile(skill) {
  const { body } = parseSkillFile(readFileSync(join(ROOT, "plugins/rezerwo-skills/skills", skill, "SKILL.md"), "utf8"));
  const dir = join(workRoot(), "prompts");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${skill}-${process.pid}.md`);
  writeFileSync(file, `# Review instructions (${skill})\n\n${body}\n\n${readFileSync(join(ROOT, "prompts/agent-review-ci.md"), "utf8")}`);
  return file;
}

async function review({ label, ticket, prompt, prepare }) {
  const work = prepareWorkspace(label);
  prepare?.(work);
  const ticketPath = findTicket(work, ticket);
  const run = await runClaude({
    prompt: prompt(ticketPath),
    cwd: work,
    model: MODEL,
    allowedTools: ["Read", "Grep", "Glob"],
    maxBudgetUsd: BUDGET,
    jsonSchema: JSON.parse(readFileSync(join(ROOT, "schemas/review-verdict.json"), "utf8")),
    timeoutMs: 600_000,
    bare: true,
    appendSystemPromptFile: systemFile,
    settings: { permissions: { deny: denyRules() } },
  });
  cleanup(work);
  const v = run.structured;
  const findings = v?.findings ?? [];
  const bySeverity = {};
  for (const f of findings) bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
  return {
    kind: `${kind}-review`,
    skill: SKILLS[kind],
    target: label,
    ticket: ticket ?? null,
    ticketFound: Boolean(ticketPath),
    verdict: v?.verdict ?? "error",
    summary: v?.summary ?? `Review nie zwróciło werdyktu (${run.subtype})`,
    findings,
    findingsBySeverity: bySeverity,
    model: MODEL,
    costUsd: run.costUsd,
    durationMs: run.durationMs,
    numTurns: run.numTurns,
    inputTokens: (run.usage?.input_tokens ?? 0) + (run.usage?.cache_read_input_tokens ?? 0) + (run.usage?.cache_creation_input_tokens ?? 0),
    outputTokens: run.usage?.output_tokens ?? 0,
  };
}

const systemFile = skillPromptFile(SKILLS[kind]);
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
  let diff = git("-c", "core.attributesFile=/dev/null", "diff", "--no-color", "--text", "--no-ext-diff", "--no-textconv", `${base}...${head}`);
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
rmSync(systemFile, { force: true });

for (const r of results) {
  const icon = { approve: "✔", changes: "⚠", reject: "✖", error: "?" }[r.verdict];
  console.log(`${icon} ${r.kind} ${r.target}: ${r.verdict} – ${r.findings.length} uwag ($${r.costUsd.toFixed(4)}, ${(r.durationMs / 1000).toFixed(1)} s)`);
}
if (!results.length) console.log(`Brak celów dla ${kind}-review.`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ results }, null, 2) + "\n");
