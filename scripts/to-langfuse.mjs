#!/usr/bin/env node
// Wysyłka metryk CI do Langfuse.
//   node scripts/to-langfuse.mjs metrics.json
//     Jeden ślad na przebieg workflow (OTLP/HTTP JSON → /api/public/otel/v1/traces):
//     span główny z metadanymi PR-a i po jednej generacji na wywołanie modelu (model, tokeny, koszt).
//   node scripts/to-langfuse.mjs --pr-closed --pr <numer> --head-ref <gałąź> --merged true|false
//     Ocena `merged` (1/0) na śladach wszystkich przebiegów skill-check i app-check tego PR-a.
// Zmienne: LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_HOST (domyślnie https://cloud.langfuse.com),
//          przy --pr-closed także GITHUB_TOKEN i GITHUB_REPOSITORY.
// Bez kluczy skrypt kończy się sukcesem i nic nie wysyła – Langfuse jest opcjonalny.
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { github } from "./lib/github.mjs";

const env = process.env;
const HOST = (env.LANGFUSE_HOST || "https://cloud.langfuse.com").replace(/\/$/, "");
const WORKFLOWS = ["skill-check", "app-check"];
const args = process.argv.slice(2);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };

if (!env.LANGFUSE_PUBLIC_KEY || !env.LANGFUSE_SECRET_KEY) {
  console.log("Langfuse: brak LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY – pomijam wysyłkę.");
  process.exit(0);
}
const auth = "Basic " + Buffer.from(`${env.LANGFUSE_PUBLIC_KEY}:${env.LANGFUSE_SECRET_KEY}`).toString("base64");

const hex = (s, len) => createHash("sha256").update(s).digest("hex").slice(0, len);
/** Deterministyczny identyfikator śladu – pozwala dopisać ocenę po zamknięciu PR-a. */
export const traceIdFor = (repository, kind, runId, attempt) => hex(`${repository}:${kind}:${runId}:${attempt}`, 32);

async function post(path, body, extraHeaders = {}) {
  const res = await fetch(`${HOST}${path}`, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json", ...extraHeaders },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Langfuse ${path}: ${res.status} ${text.slice(0, 500)}`);
  return text;
}

// --- atrybuty OTLP ---
function attr(key, value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return { key, value: { arrayValue: { values: value.map((v) => ({ stringValue: String(v) })) } } };
  if (typeof value === "boolean") return { key, value: { boolValue: value } };
  if (typeof value === "number") return Number.isInteger(value) ? { key, value: { intValue: String(value) } } : { key, value: { doubleValue: value } };
  if (typeof value === "object") return { key, value: { stringValue: JSON.stringify(value) } };
  return { key, value: { stringValue: String(value) } };
}
const attrs = (obj) => Object.entries(obj).map(([k, v]) => attr(k, v)).filter(Boolean);
const nanos = (ms) => `${BigInt(Math.round(ms)) * 1_000_000n}`;

/** Wywołania modelu zapisane w metrics.json, w kolejności wykonania. */
function modelCalls(m) {
  const calls = [];
  for (const s of m.skills ?? []) {
    if (s.security) {
      calls.push({ name: `security ${s.name}`, model: s.security.model, costUsd: s.security.costUsd, durationMs: s.security.durationMs,
        meta: { skill: s.name, step: "security", verdict: s.security.verdict } });
    }
    for (const c of s.eval?.cases ?? []) {
      for (const v of [c.candidate, c.reference].filter(Boolean)) {
        calls.push({ name: `eval ${s.name} ${c.id} ${v.variant}`, model: s.eval.model, costUsd: v.costUsd, durationMs: v.durationMs,
          input: v.inputTokens, output: v.outputTokens,
          meta: { skill: s.name, step: "eval", case: c.id, variant: v.variant, score: v.score, status: c.status } });
      }
      if (c.judgeCostUsd) calls.push({ name: `judge ${s.name} ${c.id}`, model: s.eval.judgeModel, costUsd: c.judgeCostUsd, durationMs: 0, meta: { skill: s.name, step: "judge", case: c.id } });
    }
  }
  for (const r of m.reviews ?? []) {
    if (r.verdict === "skipped" || !r.numTurns) continue;
    calls.push({ name: `${r.kind} ${r.reviewer}${r.ticket ? ` ${r.ticket}` : ""}`, model: r.model, costUsd: r.costUsd, durationMs: r.durationMs,
      input: r.inputTokens, output: r.outputTokens,
      meta: { reviewer: r.reviewer, skill: r.skill, step: r.kind, ticket: r.ticket, verdict: r.verdict, findings: r.findings,
        premiumRequests: r.premiumRequests, aiCredits: r.aiCredits } });
  }
  return calls;
}

async function sendRun(file) {
  const m = JSON.parse(readFileSync(file, "utf8"));
  const run = m.run;
  const kind = run.kind || "skill-check";
  const traceId = traceIdFor(run.repository || "local", kind, run.id, run.attempt || 1);
  const rootId = hex(`${traceId}:root`, 16);
  const calls = modelCalls(m);
  const totalMs = calls.reduce((s, c) => s + (c.durationMs || 0), 0);
  const start = Math.min(Date.parse(run.startedAt) || Date.now(), Date.now() - totalMs);

  // Atrybuty śladu kopiujemy na każdy span – Langfuse filtruje i agreguje po obserwacjach.
  const traceAttrs = {
    "langfuse.trace.name": kind,
    "langfuse.session.id": run.pr ? `${run.repository}#${run.pr}` : null,
    "langfuse.user.id": run.author,
    "langfuse.trace.tags": [kind, ...(run.pr ? [`pr-${run.pr}`] : [])],
    "langfuse.trace.metadata.pr": run.pr,
    "langfuse.trace.metadata.author": run.author,
    "langfuse.trace.metadata.head_sha": run.headSha,
    "langfuse.trace.metadata.run_id": run.id,
    "langfuse.trace.metadata.attempt": run.attempt,
    "langfuse.trace.metadata.total_cost_usd": m.totals?.costUsd,
  };

  let t = start;
  const spans = calls.map((c, i) => {
    const s = t; t += c.durationMs || 0;
    return {
      traceId, spanId: hex(`${traceId}:${i}`, 16), parentSpanId: rootId, name: c.name, kind: 1,
      startTimeUnixNano: nanos(s), endTimeUnixNano: nanos(t),
      attributes: attrs({
        ...traceAttrs,
        "langfuse.observation.type": "generation",
        "langfuse.observation.model.name": c.model,
        "langfuse.observation.usage_details": c.input || c.output ? { input: c.input ?? 0, output: c.output ?? 0 } : null,
        "langfuse.observation.cost_details": c.costUsd == null ? null : { total: c.costUsd },
        ...Object.fromEntries(Object.entries(c.meta).map(([k, v]) => [`langfuse.observation.metadata.${k}`, v])),
      }),
    };
  });
  spans.unshift({
    traceId, spanId: rootId, name: kind, kind: 1,
    startTimeUnixNano: nanos(start), endTimeUnixNano: nanos(Math.max(t, start + 1)),
    attributes: attrs({
      ...traceAttrs,
      "langfuse.observation.type": "span",
      // Werdykty bez treści uwag: liczby i etykiety, nic z PR-a.
      "langfuse.observation.output": {
        build: m.build?.result,
        skills: (m.skills ?? []).map((s) => ({ name: s.name, gate: s.gateVerdict, eval: s.eval ? { mode: s.eval.mode, candidate: s.eval.scoreCandidate, reference: s.eval.scoreReference, max: s.eval.scoreMax } : null })),
        reviews: (m.reviews ?? []).map((r) => ({ kind: r.kind, reviewer: r.reviewer, verdict: r.verdict, findings: r.findings })),
        costUsd: m.totals?.costUsd,
      },
    }),
  });

  const body = {
    resourceSpans: [{
      resource: { attributes: attrs({ "service.name": "rezerwo-ci" }) },
      scopeSpans: [{ scope: { name: "rezerwo-ci" }, spans }],
    }],
  };
  await post("/api/public/otel/v1/traces", body, { "x-langfuse-ingestion-version": "4" });
  console.log(`Langfuse: wysłano ślad ${kind} (${calls.length} wywołań modelu, $${m.totals?.costUsd ?? 0}) trace=${traceId}`);
}

async function scoreClosedPr() {
  const pr = Number(opt("--pr"));
  const headRef = opt("--head-ref");
  const merged = opt("--merged") === "true";
  if (!pr || !headRef) throw new Error("--pr-closed wymaga --pr i --head-ref");
  const traceIds = [];
  for (const workflow of WORKFLOWS) {
    for (let page = 1; page <= 5; page++) {
      const { workflow_runs: runs } = await github(`/actions/workflows/${workflow}.yml/runs?event=pull_request_target&branch=${encodeURIComponent(headRef)}&per_page=100&page=${page}`);
      for (const r of runs) {
        if (r.display_title !== `${workflow} PR #${pr}`) continue;
        for (let a = 1; a <= (r.run_attempt || 1); a++) traceIds.push(traceIdFor(env.GITHUB_REPOSITORY, workflow, String(r.id), a));
      }
      if (runs.length < 100) break;
    }
  }
  if (!traceIds.length) { console.log(`Langfuse: brak przebiegów CI dla PR #${pr}.`); return; }
  const now = new Date().toISOString();
  const batch = traceIds.map((traceId) => ({
    id: randomUUID(),
    type: "score-create",
    timestamp: now,
    // Stałe id oceny: ponowne zamknięcie PR-a nadpisuje ocenę zamiast ją dublować.
    body: { id: hex(`${traceId}:merged`, 32), traceId, name: "merged", value: merged ? 1 : 0, dataType: "BOOLEAN", comment: `PR #${pr} ${merged ? "przyjęty" : "odrzucony"}` },
  }));
  await post("/api/public/ingestion", { batch });
  console.log(`Langfuse: ocena merged=${merged ? 1 : 0} na ${traceIds.length} śladach PR #${pr}.`);
}

try {
  if (args.includes("--pr-closed")) await scoreClosedPr();
  else if (args[0]) await sendRun(args[0]);
  else { console.error("Użycie: node scripts/to-langfuse.mjs metrics.json | --pr-closed --pr N --head-ref gałąź --merged true|false"); process.exit(2); }
} catch (e) {
  // Langfuse nie może zablokować PR-a: błąd wysyłki tylko ostrzeżeniem.
  console.log(`::warning::Langfuse: ${e.message}`);
}
