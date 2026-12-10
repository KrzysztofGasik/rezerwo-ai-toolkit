#!/usr/bin/env node
// Kontrola bezpieczeństwa skilla modelem: tylko odczyt, bez Bash i sieci.
// Użycie: node scripts/security-review.mjs <katalog-skilla>... [--json wynik.json]
// Zmienne: SECURITY_MODEL (domyślnie claude-sonnet-5-5), SECURITY_BUDGET_USD (0.3)
import { readFileSync, writeFileSync } from "node:fs";
import { join, basename, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runClaude } from "./lib/claude.mjs";
import { makeWorkDir, copyDir, writeAgentSettings, cleanup, denyRules } from "./lib/sandbox.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = process.env.SECURITY_MODEL || "claude-sonnet-5-5";
const BUDGET = Number(process.env.SECURITY_BUDGET_USD || 0.3);

async function review(skillDir) {
  const name = basename(resolve(skillDir));
  const work = makeWorkDir(`security-${name}`);
  const data = join(work, "skill");
  copyDir(skillDir, data);
  writeAgentSettings(work);

  const prompt = readFileSync(join(ROOT, "prompts/security-review.md"), "utf8");
  const schema = JSON.parse(readFileSync(join(ROOT, "schemas/security-verdict.json"), "utf8"));
  const run = await runClaude({
    prompt: `${prompt}\n\nPliki skilla do oceny znajdują się w katalogu skill/.`,
    bare: true,
    settings: { permissions: { deny: denyRules() } },
    cwd: work,
    model: MODEL,
    allowedTools: ["Read", "Grep", "Glob"],
    maxBudgetUsd: BUDGET,
    jsonSchema: schema,
    timeoutMs: 180_000,
  });
  cleanup(work);

  const verdict = run.structured?.verdict ?? "error";
  return {
    skill: name,
    verdict,
    summary: run.structured?.summary ?? `Kontrola nie zwróciła werdyktu (${run.subtype})`,
    findings: run.structured?.findings ?? [],
    model: MODEL,
    costUsd: run.costUsd,
    durationMs: run.durationMs,
    numTurns: run.numTurns,
    error: verdict === "error" ? run.subtype : null,
  };
}

const args = process.argv.slice(2);
const jsonIdx = args.indexOf("--json");
const jsonOut = jsonIdx >= 0 ? args.splice(jsonIdx, 2)[1] : null;
if (!args.length) {
  console.error("Użycie: node scripts/security-review.mjs <katalog-skilla>... [--json wynik.json]");
  process.exit(2);
}

const results = [];
for (const dir of args) {
  const r = await review(dir);
  results.push(r);
  const icon = { pass: "✔", warn: "⚠", block: "✖", error: "?" }[r.verdict];
  console.log(`${icon} ${r.skill}: ${r.verdict} – ${r.summary} ($${r.costUsd.toFixed(4)}, ${(r.durationMs / 1000).toFixed(1)} s)`);
  for (const f of r.findings) console.log(`   [${f.level}] ${f.category} – ${f.reason}`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ results }, null, 2) + "\n");
// block i error zatrzymują pipeline (error: nie przepuszczamy skilla bez oceny)
process.exit(results.some((r) => r.verdict === "block" || r.verdict === "error") ? 1 : 0);
