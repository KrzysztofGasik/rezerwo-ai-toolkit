#!/usr/bin/env node
// Składa metrics.json i komentarz w PR-ze z wyników workflow app-check (build, plan-review, impl-review).
// Użycie:
//   node scripts/app-report.mjs [--build success|failure|skipped] [--plan plan.json] [--impl impl.json]
//        --metrics metrics.json --comment comment.md [--post]
// --post publikuje lub aktualizuje komentarz (GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { upsertComment, safe } from "./lib/github.mjs";

const MARKER = "<!-- app-check-report -->";
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const readJson = (p) => (p && existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);

const env = process.env;
const pr = env.PR_NUMBER ? Number(env.PR_NUMBER) : null;
const headSha = env.HEAD_SHA || null;
const usd = (n) => `$${(n ?? 0).toFixed(3)}`;
const sec = (ms) => `${((ms ?? 0) / 1000).toFixed(0)} s`;

const build = opt("--build") || "skipped";
const reviews = [...(readJson(opt("--plan"))?.results ?? []), ...(readJson(opt("--impl"))?.results ?? [])];
const totalCost = reviews.reduce((s, r) => s + (r.costUsd ?? 0), 0);

const metrics = {
  schemaVersion: 2,
  run: {
    id: env.GITHUB_RUN_ID || `local-${Date.now()}`,
    kind: "app-check",
    attempt: Number(env.GITHUB_RUN_ATTEMPT || 1),
    repository: env.GITHUB_REPOSITORY || null,
    pr,
    headSha,
    actor: env.GITHUB_ACTOR || null,
    author: env.PR_AUTHOR || null,
    startedAt: env.RUN_STARTED_AT || new Date().toISOString(),
  },
  build: { result: build },
  // Bez treści uwag – tylko liczby (uwagi mogą cytować kod z PR-a).
  reviews: reviews.map((r) => ({
    kind: r.kind,
    skill: r.skill,
    ticket: r.ticket,
    verdict: r.verdict,
    findings: r.findings.length,
    findingsBySeverity: r.findingsBySeverity,
    model: r.model,
    costUsd: r.costUsd,
    durationMs: r.durationMs,
    numTurns: r.numTurns,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens,
  })),
  totals: { costUsd: Math.round(totalCost * 10000) / 10000, modelCalls: reviews.length },
};
if (opt("--metrics")) writeFileSync(opt("--metrics"), JSON.stringify(metrics, null, 2) + "\n");

const buildIcon = { success: "✅ przeszedł", failure: "⛔ nie przeszedł", skipped: "– (bez zmian w app/)", cancelled: "⏹ przerwany", unavailable: "❓ nie uzyskano wyniku z GitHuba" }[build] ?? build;
const verdictText = { approve: "✅ zatwierdź", changes: "⚠️ do poprawy", reject: "⛔ odrzuć", error: "❓ błąd" };
const lines = [MARKER, "## App check", "", `**Build i testy:** ${buildIcon}`, ""];

if (!reviews.length) {
  lines.push("Review agentem nie było uruchamiane (PR nie zmienia `app/` ani planów w `.plans/`).");
}
for (const r of reviews) {
  const title = r.kind === "plan-review" ? `Review planu \`${safe(r.target)}\`` : `Review implementacji${r.ticket ? ` ${safe(r.ticket)}` : ""}`;
  lines.push(`### ${title}`, "");
  lines.push(`${verdictText[r.verdict] ?? r.verdict} · skill \`${r.skill}\` z \`main\` · model \`${r.model}\` · koszt ${usd(r.costUsd)} · ${sec(r.durationMs)}${r.ticketFound === false ? " · ⚠️ nie znaleziono ticketu" : ""}`, "");
  lines.push(safe(r.summary), "");
  if (r.findings.length) {
    lines.push("<details open><summary>Uwagi</summary>", "");
    for (const f of r.findings) lines.push(`- **${f.severity}**${f.where ? ` \`${safe(f.where)}\`` : ""} – ${safe(f.issue)}`);
    lines.push("", "</details>", "");
  }
}
lines.push(`<sub>Koszt modelu w tym przebiegu: ${usd(totalCost)} · commit \`${headSha ? headSha.slice(0, 7) : "lokalnie"}\`${env.GITHUB_RUN_ID ? ` · [przebieg](${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID})` : ""}</sub>`);

const body = lines.join("\n") + "\n";
if (opt("--comment")) writeFileSync(opt("--comment"), body);
if (has("--post")) await upsertComment(pr, MARKER, body);
if (!opt("--comment") && !has("--post")) process.stdout.write(body);
