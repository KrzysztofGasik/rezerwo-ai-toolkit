#!/usr/bin/env node
// Składa metrics.json i komentarz w PR-ze z wyników lint, security i eval.
// Użycie:
//   node scripts/report.mjs --lint lint.json [--security security.json] [--eval-dir katalog]
//        --metrics metrics.json --comment comment.md [--post]
//   node scripts/report.mjs --fork --comment comment.md [--post]
// --post publikuje lub aktualizuje komentarz (GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER).
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { findComment as findCommentBy, upsertComment, safe } from "./lib/github.mjs";

const MARKER = "<!-- skill-check-report -->";
const EVAL_START = "<!-- skill-check-eval-start -->";
const EVAL_END = "<!-- skill-check-eval-end -->";

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const readJson = (p) => (p && existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);

const env = process.env;
const pr = env.PR_NUMBER ? Number(env.PR_NUMBER) : null;
const headSha = env.HEAD_SHA || null;
const shortSha = headSha ? headSha.slice(0, 7) : "lokalnie";
const usd = (n) => `$${(n ?? 0).toFixed(3)}`;
const sec = (ms) => `${((ms ?? 0) / 1000).toFixed(0)} s`;

const findComment = () => findCommentBy(pr, MARKER);
const upsert = (body) => upsertComment(pr, MARKER, body);

// --- PR z forka ---
if (has("--fork")) {
  const body = `${MARKER}\n## Skill check\n\nTen pull request pochodzi z forka, więc nie dostaje sekretów i kroki z modelem (kontrola bezpieczeństwa, eval) zostały pominięte. Na warsztacie otwieraj PR-y z gałęzi w tym repozytorium – instrukcja w CONTRIBUTING.md.\n`;
  writeFileSync(opt("--comment"), body);
  if (has("--post")) await upsert(body);
  process.exit(0);
}

const lint = readJson(opt("--lint"))?.results ?? [];
const security = readJson(opt("--security"))?.results ?? [];
const evalDir = opt("--eval-dir");
const evals = evalDir && existsSync(evalDir)
  ? readdirSync(evalDir).filter((f) => f.endsWith(".json")).map((f) => readJson(join(evalDir, f)))
  : [];

const names = [...new Set([...lint.map((r) => r.skill), ...security.map((r) => r.skill), ...evals.map((e) => e.skill)])].sort();

const skills = names.map((name) => {
  const l = lint.find((r) => r.skill === name);
  const s = security.find((r) => r.skill === name);
  const e = evals.find((r) => r.skill === name);
  const gateVerdict =
    l?.verdict === "block" || s?.verdict === "block" || s?.verdict === "error" ? "block"
      : l?.verdict === "warn" || s?.verdict === "warn" ? "warn" : "pass";
  return {
    name,
    gateVerdict,
    lint: { verdict: l?.verdict ?? "pass", findings: l?.findings?.length ?? 0 },
    security: s ? {
      verdict: s.verdict,
      findings: s.findings.length,
      categories: [...new Set(s.findings.map((f) => f.category))],
      costUsd: s.costUsd,
      durationMs: s.durationMs,
      model: s.model,
    } : null,
    eval: e ? {
      mode: e.mode,
      casesChanged: Boolean(e.casesChanged),
      model: e.model,
      judgeModel: e.judgeModel,
      costUsd: e.costUsd,
      budgetExceeded: e.budgetExceeded,
      scoreCandidate: e.scoreCandidate,
      scoreReference: e.scoreReference,
      scoreMax: e.scoreMax,
      costCandidateUsd: e.costCandidateUsd,
      costReferenceUsd: e.costReferenceUsd,
      cases: e.cases.map(({ checks, judge, ...rest }) => rest),
    } : null,
    _raw: { l, s, e },
  };
});

const totalCost = skills.reduce((sum, s) => sum + (s.security?.costUsd ?? 0) + (s.eval?.costUsd ?? 0), 0);
const modelCalls = skills.reduce((n, s) => n + (s.security ? 1 : 0) + (s.eval?.cases.reduce((m, c) => m + (c.status === "skipped_budget" ? 0 : 2) + (c.judgeCostUsd ? 1 : 0), 0) ?? 0), 0);

const metrics = {
  schemaVersion: 2,
  run: {
    kind: "skill-check",
    id: env.GITHUB_RUN_ID || `local-${Date.now()}`,
    attempt: Number(env.GITHUB_RUN_ATTEMPT || 1),
    repository: env.GITHUB_REPOSITORY || null,
    pr,
    headSha,
    actor: env.GITHUB_ACTOR || null,
    author: env.PR_AUTHOR || null,
    startedAt: env.RUN_STARTED_AT || new Date().toISOString(),
    evalRequested: env.EVAL_REQUESTED === "true",
  },
  skills: skills.map(({ _raw, ...s }) => s),
  totals: { costUsd: Math.round(totalCost * 10000) / 10000, modelCalls },
};
if (opt("--metrics")) writeFileSync(opt("--metrics"), JSON.stringify(metrics, null, 2) + "\n");

// --- komentarz ---
// Treść skilla jest niezaufana: safe() usuwa wzmianki @ i znaczniki HTML.
const icon = { pass: "✅", warn: "⚠️", block: "⛔", error: "❓" };
const lines = [MARKER, "## Skill check", ""];

if (!skills.length) {
  lines.push("Ten PR nie zmienia żadnego skilla – nic do sprawdzenia.");
} else {
  lines.push("| Skill | Lint | Bezpieczeństwo | Wynik |", "|---|---|---|---|");
  for (const s of skills) {
    const sec = s.security ? `${icon[s.security.verdict]} ${s.security.verdict}` : "– (pominięte)";
    lines.push(`| \`${s.name}\` | ${icon[s.lint.verdict]} ${s.lint.verdict} | ${sec} | ${icon[s.gateVerdict]} ${s.gateVerdict === "block" ? "zablokowany" : "przepuszczony"} |`);
  }
  for (const s of skills) {
    const { l, s: sr } = s._raw;
    const lintFindings = l?.findings ?? [];
    const secFindings = sr?.findings ?? [];
    if (!lintFindings.length && !secFindings.length) continue;
    lines.push("", `<details><summary><b>${s.name}</b>: znaleziska (${lintFindings.length + secFindings.length})</summary>`, "");
    for (const f of lintFindings) lines.push(`- lint \`${f.level}\` **${f.id}**: ${safe(f.msg)} (\`${safe(f.where)}\`)`);
    if (sr?.summary) lines.push("", `Kontrola modelem: ${safe(sr.summary)}`, "");
    for (const f of secFindings) lines.push(`- model \`${f.level}\` **${f.category}**: ${safe(f.reason)}\n  > ${safe(f.quote).slice(0, 200)}`);
    lines.push("", "</details>");
  }
}

// Sekcja evalu: nowa albo przeniesiona z poprzedniego komentarza.
let evalSection = null;
const withEval = skills.filter((s) => s.eval);
if (withEval.length) {
  const e = [EVAL_START, "", `### Eval (commit \`${shortSha}\`)`, ""];
  for (const s of withEval) {
    const ev = s.eval;
    const cases = s._raw.e.cases;
    const before = ev.mode === "baseline";
    const [colC, colR] = before ? ["Po (PR)", "Przed (main)"] : ["Ze skillem", "Bez skilla"];
    e.push(`**\`${s.name}\`** – ${before ? "nowa wersja kontra wersja z bazy PR-a" : "nowy skill: ze skillem kontra bez skilla"} · model \`${ev.model}\`, sędzia \`${ev.judgeModel}\``, "");
    e.push(`| Przypadek | Status | ${colR} | ${colC} | Koszt ${colR.toLowerCase()} / ${colC.toLowerCase()} | Czas |`, "|---|---|---|---|---|---|");
    for (const c of cases) {
      if (c.status === "skipped_budget") { e.push(`| ${safe(c.id)} | ⏭ pominięty (budżet) | – | – | – | – |`); continue; }
      const max = c.candidate.checksTotal + c.candidate.rubricMax;
      const st = { ok: "✅", skill_not_invoked: "⚠️ skill się nie uruchomił", error: "❓ błąd" }[c.status];
      e.push(`| ${safe(c.id)} | ${st} | ${c.reference.score}/${max} | ${c.candidate.score}/${max} | ${usd(c.reference.costUsd)} / ${usd(c.candidate.costUsd)} | ${sec(c.reference.durationMs)} / ${sec(c.candidate.durationMs)} |`);
    }
    const diff = ev.scoreCandidate - ev.scoreReference;
    e.push("");
    if (cases.some((c) => c.status === "skill_not_invoked")) {
      e.push("⚠️ W części przypadków model nie uruchomił skilla. Popraw pole `description`: powinno mówić, kiedy użyć skilla, słowami, których użyje użytkownik.", "");
    }
    if (ev.casesChanged) e.push("⚠️ Ten PR zmienia też `evals/cases.yaml`. Obie wersje oceniono na przypadkach z PR-a – sprawdź, czy zmiana przypadków nie ułatwia zadania.", "");
    if (ev.scoreMax > 0) {
      const who = before ? "Nowa wersja" : "Skill";
      const verdict = diff > 0 ? `poprawia wynik o **${diff} pkt** (${ev.scoreCandidate}/${ev.scoreMax} wobec ${ev.scoreReference}/${ev.scoreMax})`
        : diff === 0 ? `**nie poprawia** wyniku (${ev.scoreCandidate}/${ev.scoreMax} w obu wariantach)`
          : `**pogarsza** wynik o ${-diff} pkt (${ev.scoreCandidate}/${ev.scoreMax} wobec ${ev.scoreReference}/${ev.scoreMax})`;
      const costDelta = (ev.costCandidateUsd ?? 0) - (ev.costReferenceUsd ?? 0);
      const costNote = ev.costReferenceUsd ? ` Koszt przebiegów: ${usd(ev.costCandidateUsd)} wobec ${usd(ev.costReferenceUsd)} (${costDelta >= 0 ? "+" : ""}${Math.round((costDelta / ev.costReferenceUsd) * 100)}%).` : "";
      e.push(`Wniosek: ${who} ${verdict}.${costNote} Koszt całego evalu ${usd(ev.costUsd)}.`);
    }
    if (ev.budgetExceeded) e.push("", `⏭ Przekroczono budżet evalu – część przypadków pominięto.`);
    e.push("");
  }
  e.push("_Jeden przebieg na wariant – różnice o 1–2 pkt mogą być szumem._", "", EVAL_END);
  evalSection = e.join("\n");
}

let previousEval = null;
if (!evalSection && has("--post") && pr) {
  const existing = await findComment();
  const m = existing?.body?.match(new RegExp(`${EVAL_START}[\\s\\S]*?${EVAL_END}`));
  if (m) previousEval = m[0];
}

lines.push("");
if (evalSection) lines.push(evalSection);
else if (previousEval) lines.push(previousEval.replace("### Eval (commit", "### Eval z wcześniejszego commita (commit"));
else if (skills.some((s) => s.gateVerdict !== "block")) lines.push("Eval nie był uruchamiany. Dodaj etykietę **`run-eval`**, żeby porównać nową wersję skilla z wersją z `main` (albo, dla nowego skilla, wynik ze skillem i bez niego).");

lines.push("", `<sub>Koszt modelu w tym przebiegu: ${usd(totalCost)} · commit \`${shortSha}\`${env.GITHUB_RUN_ID ? ` · [przebieg](${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID})` : ""}</sub>`);

const body = lines.join("\n") + "\n";
if (opt("--comment")) writeFileSync(opt("--comment"), body);
if (has("--post")) await upsert(body);
if (!opt("--comment") && !has("--post")) process.stdout.write(body);
