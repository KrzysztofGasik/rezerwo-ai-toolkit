#!/usr/bin/env node
// Składa metrics.json i komentarz w PR-ze z wyników workflow app-check (build, plan-review, impl-review).
// Użycie:
//   node scripts/app-report.mjs [--build success|failure|skipped] --reviews out
//        --metrics metrics.json --comment comment.md [--post]
// --post publikuje lub aktualizuje komentarz (GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { upsertComment, safe } from "./lib/github.mjs";

const MARKER = "<!-- app-check-report -->";
const REVIEWERS = ["claude", "openai"];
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
const reviewDir = opt("--reviews");
const reviews = reviewDir ? ["plan", "impl"].flatMap((kind) =>
  REVIEWERS.flatMap((reviewer) => readJson(join(reviewDir, `${kind}-${reviewer}.json`))?.results ?? [])) : [];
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
    target: r.target,
    reviewer: r.reviewer,
    verdict: r.verdict,
    findings: r.findings.length,
    findingsBySeverity: r.findingsBySeverity,
    model: r.model,
    costUsd: r.costUsd,
    premiumRequests: r.premiumRequests,
    aiCredits: r.aiCredits,
    durationMs: r.durationMs,
    numTurns: r.numTurns,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens,
  })),
  totals: { costUsd: Math.round(totalCost * 10000) / 10000, modelCalls: reviews.filter((r) => r.numTurns > 0).length },
};
if (opt("--metrics")) writeFileSync(opt("--metrics"), JSON.stringify(metrics, null, 2) + "\n");

const buildIcon = { success: "✅ przeszedł", failure: "⛔ nie przeszedł", skipped: "– (bez zmian w app/)", cancelled: "⏹ przerwany", unavailable: "❓ nie uzyskano wyniku z GitHuba" }[build] ?? build;
const verdictText = { approve: "✅ zatwierdź", changes: "⚠️ do poprawy", reject: "⛔ odrzuć", error: "❓ błąd" };
const lines = [MARKER, "## App check", "", `**Build i testy:** ${buildIcon}`, ""];

const groups = new Map();
for (const r of reviews) {
  const key = `${r.kind}:${r.target}`;
  if (!groups.has(key)) groups.set(key, {});
  groups.get(key)[r.reviewer] = r;
}
if (!groups.size) lines.push("Brak wyników review dla zmienionych artefaktów.", "");

const severity = (r) => ["critical", "major", "minor"].map((s) => `${s}: ${r.findingsBySeverity[s] ?? 0}`).join(", ");
const row = (label, pair, format) => `| ${label} | ${pair.map((r) => r ? safe(format(r)).replaceAll("|", "&#124;") : "brak wyniku").join(" | ")} |`;
for (const group of groups.values()) {
  const pair = REVIEWERS.map((name) => group[name]);
  const r = pair.find(Boolean);
  const title = r.kind === "plan-review" ? `Review planu \`${safe(r.target)}\`` : `Review implementacji${r.ticket ? ` ${safe(r.ticket)}` : ""}`;
  lines.push(`### ${title}`, "", `Skill: \`${r.skill}\` z bazy PR-a${pair.some((x) => x?.ticketFound === false) ? " - nie znaleziono ticketu" : ""}.`, "",
    "| | A: Claude | B: GitHub Copilot |", "| --- | --- | --- |",
    row("Werdykt", pair, (x) => x.verdict === "skipped" ? x.summary : verdictText[x.verdict]),
    row("Model", pair, (x) => x.model),
    row("Uwagi", pair, (x) => x.verdict === "skipped" || x.verdict === "error" ? "-" : severity(x)),
    row("Koszt", pair, (x) => x.reviewer === "openai"
      ? [x.premiumRequests == null ? null : `${x.premiumRequests} premium requests`,
        x.aiCredits == null ? null : `${x.aiCredits} AI credits`].filter(Boolean).join(" / ") || "-"
      : x.costUsd == null ? "-" : usd(x.costUsd)),
    row("Czas", pair, (x) => x.verdict === "skipped" ? "-" : sec(x.durationMs)), "");
  for (const [i, x] of pair.entries()) {
    if (!x || x.verdict === "skipped") continue;
    const name = i === 0 ? "A: Claude" : "B: GitHub Copilot";
    lines.push(`**${name}:** ${safe(x.summary)}`, "");
    if (x.findings.length) {
      lines.push(`<details open><summary>Uwagi (${name})</summary>`, "");
      for (const f of x.findings) lines.push(`- **${f.severity}**${f.where ? ` \`${safe(f.where)}\`` : ""} - ${safe(f.issue)}`);
      lines.push("", "</details>", "");
    }
  }
}
if (groups.size) lines.push("Nie dopasowujemy uwag automatycznie: to samo miejsce może oznaczać inny problem, a sekcje planu nie mają numerów linii.", "");
lines.push(`<sub>Znany koszt modeli w tym przebiegu: ${usd(totalCost)} · commit \`${headSha ? headSha.slice(0, 7) : "lokalnie"}\`${env.GITHUB_RUN_ID ? ` · [przebieg](${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID})` : ""}</sub>`);

const body = lines.join("\n") + "\n";
if (opt("--comment")) writeFileSync(opt("--comment"), body);
if (has("--post")) await upsertComment(pr, MARKER, body);
if (!opt("--comment") && !has("--post")) process.stdout.write(body);
