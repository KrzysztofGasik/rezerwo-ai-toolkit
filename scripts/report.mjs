#!/usr/bin/env node
// Składa metrics.json i komentarz w PR-ze z wyników lint, security i eval.
// Użycie:
//   node scripts/report.mjs --lint lint.json [--security security.json] [--eval-dir katalog]
//        --metrics metrics.json --comment comment.md [--post]
//   node scripts/report.mjs --fork --comment comment.md [--post]
// --post publikuje lub aktualizuje komentarz (GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER).
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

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

async function github(path, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function findComment() {
  for (let page = 1; page <= 10; page++) {
    const list = await github(`/issues/${pr}/comments?per_page=100&page=${page}`);
    const found = list.find((c) => c.body?.includes(MARKER));
    if (found) return found;
    if (list.length < 100) return null;
  }
  return null;
}

async function upsert(body) {
  const existing = await findComment();
  if (existing) await github(`/issues/comments/${existing.id}`, { method: "PATCH", body: JSON.stringify({ body }) });
  else await github(`/issues/${pr}/comments`, { method: "POST", body: JSON.stringify({ body }) });
}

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
      model: e.model,
      judgeModel: e.judgeModel,
      costUsd: e.costUsd,
      budgetExceeded: e.budgetExceeded,
      scoreWith: e.scoreWith,
      scoreWithout: e.scoreWithout,
      scoreMax: e.scoreMax,
      cases: e.cases.map(({ checks, judge, ...rest }) => rest),
    } : null,
    _raw: { l, s, e },
  };
});

const totalCost = skills.reduce((sum, s) => sum + (s.security?.costUsd ?? 0) + (s.eval?.costUsd ?? 0), 0);
const modelCalls = skills.reduce((n, s) => n + (s.security ? 1 : 0) + (s.eval?.cases.reduce((m, c) => m + (c.status === "skipped_budget" ? 0 : 2) + (c.judgeCostUsd ? 1 : 0), 0) ?? 0), 0);

const metrics = {
  schemaVersion: 1,
  run: {
    id: env.GITHUB_RUN_ID || `local-${Date.now()}`,
    attempt: Number(env.GITHUB_RUN_ATTEMPT || 1),
    repository: env.GITHUB_REPOSITORY || null,
    pr,
    headSha,
    actor: env.GITHUB_ACTOR || null,
    startedAt: env.RUN_STARTED_AT || new Date().toISOString(),
    evalRequested: env.EVAL_REQUESTED === "true",
  },
  skills: skills.map(({ _raw, ...s }) => s),
  totals: { costUsd: Math.round(totalCost * 10000) / 10000, modelCalls },
};
if (opt("--metrics")) writeFileSync(opt("--metrics"), JSON.stringify(metrics, null, 2) + "\n");

// --- komentarz ---
// Treść skilla jest niezaufana: bez wzmianek @, które powiadomiłyby ludzi, i bez znaczników HTML.
const safe = (t) => String(t ?? "").replace(/@/g, "@\u200b").replace(/</g, "&lt;").replace(/\n/g, " ");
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
    e.push(`**\`${s.name}\`** – model \`${ev.model}\`, sędzia \`${ev.judgeModel}\``, "");
    e.push("| Przypadek | Status | Ze skillem | Bez skilla | Koszt ze / bez | Czas ze / bez |", "|---|---|---|---|---|---|");
    for (const c of cases) {
      if (c.status === "skipped_budget") { e.push(`| ${c.id} | ⏭ pominięty (budżet) | – | – | – | – |`); continue; }
      const max = c.with.checksTotal + c.with.rubricMax;
      const st = { ok: "✅", skill_not_invoked: "⚠️ skill się nie uruchomił", error: "❓ błąd" }[c.status];
      e.push(`| ${c.id} | ${st} | ${c.with.score}/${max} | ${c.without.score}/${max} | ${usd(c.with.costUsd)} / ${usd(c.without.costUsd)} | ${sec(c.with.durationMs)} / ${sec(c.without.durationMs)} |`);
    }
    const diff = ev.scoreWith - ev.scoreWithout;
    e.push("");
    if (cases.some((c) => c.status === "skill_not_invoked")) {
      e.push("⚠️ W części przypadków model nie uruchomił skilla. Popraw pole `description`: powinno mówić, kiedy użyć skilla, słowami, których użyje użytkownik.", "");
    }
    if (ev.scoreMax > 0) {
      const verdict = diff > 0 ? `poprawia wynik o **${diff} pkt** (${ev.scoreWith}/${ev.scoreMax} wobec ${ev.scoreWithout}/${ev.scoreMax})`
        : diff === 0 ? `**nie poprawia** wyniku (${ev.scoreWith}/${ev.scoreMax} w obu wariantach)`
          : `**pogarsza** wynik o ${-diff} pkt (${ev.scoreWith}/${ev.scoreMax} wobec ${ev.scoreWithout}/${ev.scoreMax})`;
      e.push(`Wniosek: skill ${verdict} przy koszcie evalu ${usd(ev.costUsd)}.`);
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
else if (skills.some((s) => s.gateVerdict !== "block")) lines.push("Eval nie był uruchamiany. Dodaj etykietę **`run-eval`**, żeby porównać wynik ze skillem i bez niego.");

lines.push("", `<sub>Koszt modelu w tym przebiegu: ${usd(totalCost)} · commit \`${shortSha}\`${env.GITHUB_RUN_ID ? ` · [przebieg](${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID})` : ""}</sub>`);

const body = lines.join("\n") + "\n";
if (opt("--comment")) writeFileSync(opt("--comment"), body);
if (has("--post")) await upsert(body);
if (!opt("--comment") && !has("--post")) process.stdout.write(body);
