import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, chmodSync, rmSync, realpathSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { reviewModel } from "../scripts/lib/review-models.mjs";
import { readReviewPath, runOpenAI } from "../scripts/lib/openai-review.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Uruchamia skrypt asynchronicznie (serwer testowy działa w tym samym procesie). */
function run(script, args, env = {}) {
  return new Promise((res, rej) => {
    const child = spawn("node", [join(ROOT, script), ...args], { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => (code === 0 ? res(out) : rej(new Error(`${script} exit ${code}: ${out}`))));
  });
}

test("eval-preflight: dopuszcza dane i blokuje konfigurację oraz uruchamianie poleceń", (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "eval-preflight-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const path = "plugins/demo/skills/sample";
  const skill = join(tmp, path);
  const out = join(tmp, "errors.txt");
  mkdirSync(skill, { recursive: true });
  const check = () => execFileSync("node", [join(ROOT, "scripts/eval-preflight.mjs"), tmp, out], {
    env: { ...process.env, SKILLS: JSON.stringify([path]) },
    stdio: "pipe",
  });
  const setSkill = (field, body = "Instrukcja.") =>
    writeFileSync(join(skill, "SKILL.md"), `---\nname: sample\ndescription: opis\n${field}\n---\n${body}\n`);
  setSkill("allowed-tools: [Read, Grep]");
  check();
  for (const [field, body, expected] of [
    ["hooks: {}", undefined, /frontmattera/],
    ["context: fork", undefined, /frontmattera/],
    ["allowed-tools: Read", "Dane !`tekst`", /polecenie dynamiczne/],
    ["allowed-tools: Read", "```!\ntekst\n```", /polecenie dynamiczne/],
  ]) {
    setSkill(field, body);
    assert.throws(check, { status: 1 });
    assert.match(JSON.parse(readFileSync(out, "utf8"))[0], expected);
  }
  setSkill("allowed-tools: Read");
  writeFileSync(join(skill, "settings.json"), "{}");
  assert.throws(check, { status: 1 });
  assert.match(JSON.parse(readFileSync(out, "utf8"))[0], /settings\.json/);
});

test("eval-preflight: przyjmuje rez-delivery z ograniczonymi regułami Bash", (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "eval-preflight-rez-delivery-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const skill = "plugins/rezerwo-skills/skills/rez-delivery";
  execFileSync("node", [join(ROOT, "scripts/eval-preflight.mjs"), ROOT, join(tmp, "errors.txt")], {
    env: { ...process.env, SKILLS: JSON.stringify([skill]) },
    stdio: "pipe",
  });
});

test("reviewModel: etykiety są mapowane niezależnie i nie pozwalają podać dowolnego modelu", () => {
  const env = { REVIEW_MODEL: "configured-claude", REVIEW_MODEL_2: "gpt-5.4-mini" };
  const labels = (...names) => ({ ...env, REVIEW_LABELS: JSON.stringify(names) });
  assert.equal(reviewModel("claude", labels("model:haiku", "model:gpt-5.4")), "claude-haiku-5-5");
  assert.equal(reviewModel("openai", labels("model:haiku", "model:gpt-5.4")), "gpt-5.4");
  assert.equal(reviewModel("claude", labels("model:haiku", "model:opus")), "configured-claude");
  assert.equal(reviewModel("openai", labels("model:gpt-6", "__proto__")), "gpt-5.4-mini");
});

test("OpenAI: narzędzie odczytu nie wychodzi poza kopię i nie odczytuje sekretów", (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "openai-read-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "app"));
  writeFileSync(join(dir, "app/example.cs"), "class Example {}");
  writeFileSync(join(dir, "app/.env.local"), "secret");
  symlinkSync("/etc", join(dir, "app/alias"));
  assert.equal(readReviewPath(dir, { path: "app", offset: 0 }), "example.cs");
  assert.equal(readReviewPath(dir, { path: "app/example.cs", offset: 0 }), "class Example {}");
  assert.match(readReviewPath(dir, { path: "app/.env.local", offset: 0 }), /Invalid/);
  assert.match(readReviewPath(dir, { path: "../outside", offset: 0 }), /Invalid/);
  assert.match(readReviewPath(dir, { path: "app/alias/passwd", offset: 0 }), /outside|cannot/);
});

test("OpenAI: recenzja używa odczytu pliku i sumuje płatne tokeny obu odpowiedzi", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "openai-review-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "changes.diff"), "+visible change");
  const verdict = { verdict: "approve", summary: "OK", findings: [] };
  const responses = [
    { status: "completed", output: [{ type: "function_call", name: "read_path", call_id: "read", arguments: '{"path":"changes.diff","offset":0}' }],
      usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 200 }, output_tokens: 10 } },
    { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(verdict) }] }],
      usage: { input_tokens: 500, output_tokens: 20 } },
  ];
  const calls = t.mock.method(globalThis, "fetch", async () => Response.json(responses.shift()));
  const r = await runOpenAI({ apiKey: "test-key", prompt: "Review", instructions: "Trusted skill",
    cwd: dir, model: "gpt-5.4-mini", maxBudgetUsd: 0.5, jsonSchema: {}, timeoutMs: 1000 });
  assert.deepEqual(r.structured, verdict);
  assert.equal(r.inputTokens, 1500);
  assert.equal(r.outputTokens, 30);
  assert.equal(r.costUsd.toFixed(7), "0.0011250");
  const request = JSON.parse(calls.mock.calls[1].arguments[1].body);
  assert.deepEqual(request.input.at(-1), { type: "function_call_output", call_id: "read", output: "+visible change" });
});

test("app-report: paruje ten sam artefakt, odróżnia pominięcie i nie wysyła surowych uwag w metrykach", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "app-report-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const shared = { kind: "impl-review", skill: "rez-implementation-review", target: "diff", ticket: "REZ-101", ticketFound: true };
  const result = { ...shared, reviewer: "claude", verdict: "changes", summary: "Brak testu @someone",
    findings: [{ severity: "major", where: "a.cs:1", issue: "SUROWA_UWAGA <script>" }],
    findingsBySeverity: { major: 1 }, model: "claude-model", costUsd: 0.12, durationMs: 3000, numTurns: 4, inputTokens: 10, outputTokens: 5 };
  const openai = { ...shared, reviewer: "openai", verdict: "approve", summary: "OK", findings: [], findingsBySeverity: {},
    model: "gpt-5.4-mini", costUsd: 0.03, durationMs: 2000, numTurns: 3, inputTokens: 20, outputTokens: 6 };
  const write = (name, value) => writeFileSync(join(dir, `${name}.json`), JSON.stringify({ results: [value] }));
  write("impl-claude", result);
  write("impl-openai", openai);
  write("plan-openai", { ...openai, kind: "plan-review", skill: "rez-plan-review", target: ".plans/REZ-101.md",
    verdict: "skipped", summary: "skipped: missing OPENAI_API_KEY", numTurns: 0, costUsd: null });
  execFileSync("node", [join(ROOT, "scripts/app-report.mjs"), "--build", "success", "--reviews", dir, "--metrics", join(dir, "m.json"), "--comment", join(dir, "c.md")]);
  const m = JSON.parse(readFileSync(join(dir, "m.json"), "utf8"));
  const c = readFileSync(join(dir, "c.md"), "utf8");
  assert.deepEqual(m.totals, { costUsd: 0.15, modelCalls: 2 });
  assert.equal(m.reviews.find((r) => r.reviewer === "claude").findings, 1);
  assert.ok(!JSON.stringify(m).includes("SUROWA_UWAGA"));
  assert.match(c, /\| Werdykt \| ⚠️ do poprawy \| ✅ zatwierdź \|/);
  assert.match(c, /\| Koszt \| \$0\.120 \| \$0\.030 \|/);
  assert.match(c, /\| Werdykt \| brak wyniku \| skipped: missing OPENAI_API_KEY \|/);
  assert.ok(!c.includes("<script>") && !c.includes("@someone"));
});

test("agent-review: brak sekretu OpenAI daje pominięty wynik dla artefaktu", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "openai-skip-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" }).trim();
  git("init", "-q");
  git("commit", "-qm", "base", "--allow-empty");
  const base = git("rev-parse", "HEAD");
  mkdirSync(join(dir, ".plans"));
  writeFileSync(join(dir, ".plans/REZ-101.md"), "# Test plan\n");
  git("add", ".plans"); git("commit", "-qm", "plan");
  const out = join(dir, "review.json");
  execFileSync("node", [join(ROOT, "scripts/agent-review.mjs"), "--kind", "plan", "--reviewer", "openai",
    "--repo", dir, "--base", base, "--json", out], { env: { ...process.env, OPENAI_API_KEY: "", REVIEW_LABELS: "[]" } });
  const [r] = JSON.parse(readFileSync(out, "utf8")).results;
  assert.deepEqual([r.target, r.reviewer, r.verdict, r.summary, r.costUsd], [
    ".plans/REZ-101.md", "openai", "skipped", "skipped: missing OPENAI_API_KEY", null,
  ]);
});

test("to-langfuse: bez kluczy nic nie wysyła i kończy się sukcesem", async () => {
  const out = await run("scripts/to-langfuse.mjs", ["nie-istnieje.json"], { LANGFUSE_PUBLIC_KEY: "", LANGFUSE_SECRET_KEY: "" });
  assert.match(out, /pomijam/);
});

test("to-langfuse: wysyła ślad OTLP z generacjami i stałym traceId", async () => {
  const requests = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => { requests.push({ url: req.url, headers: req.headers, body: JSON.parse(body) }); res.end("{}"); });
  });
  await new Promise((r) => server.listen(0, r));
  const dir = mkdtempSync(join(tmpdir(), "lf-"));
  const metrics = {
    schemaVersion: 2,
    run: { id: "123", kind: "skill-check", attempt: 1, repository: "o/r", pr: 7, author: "ala", startedAt: new Date().toISOString() },
    skills: [{ name: "s", gateVerdict: "pass", security: { verdict: "pass", model: "m", costUsd: 0.1, durationMs: 1000 },
      eval: { mode: "baseline", model: "m", judgeModel: "j", scoreCandidate: 9, scoreReference: 7, scoreMax: 9,
        cases: [{ id: "c", status: "ok", candidate: { variant: "candidate", costUsd: 0.1, durationMs: 1, inputTokens: 5, outputTokens: 2, score: 9 }, reference: { variant: "baseline", costUsd: 0.2, durationMs: 1, inputTokens: 5, outputTokens: 2, score: 7 }, judgeCostUsd: 0.01 }] } }],
    totals: { costUsd: 0.41, modelCalls: 4 },
  };
  writeFileSync(join(dir, "m.json"), JSON.stringify(metrics));
  const env = { LANGFUSE_PUBLIC_KEY: "pk", LANGFUSE_SECRET_KEY: "sk", LANGFUSE_HOST: `http://127.0.0.1:${server.address().port}` };
  try {
    await run("scripts/to-langfuse.mjs", [join(dir, "m.json")], env);
    await run("scripts/to-langfuse.mjs", [join(dir, "m.json")], env);
  } finally { server.close(); }
  assert.equal(requests.length, 2);
  const [a, b] = requests;
  assert.equal(a.url, "/api/public/otel/v1/traces");
  assert.equal(a.headers.authorization, "Basic " + Buffer.from("pk:sk").toString("base64"));
  const spans = a.body.resourceSpans[0].scopeSpans[0].spans;
  assert.equal(spans.length, 5, "span główny + security + 2 warianty + sędzia");
  assert.equal(spans[0].traceId, b.body.resourceSpans[0].scopeSpans[0].spans[0].traceId, "traceId deterministyczny");
  const attr = (s, k) => s.attributes.find((x) => x.key === k)?.value;
  assert.equal(attr(spans[0], "langfuse.session.id").stringValue, "o/r#7");
  assert.ok(spans.slice(1).every((s) => attr(s, "langfuse.observation.type").stringValue === "generation"));
  assert.ok(spans.some((s) => attr(s, "langfuse.observation.metadata.variant")?.stringValue === "baseline"));
});

test("agent-review: kopia PR-a bez .claude, ticket i plan w prompcie, tryb --bare", () => {
  const repo = mkdtempSync(join(tmpdir(), "repo-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: repo, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  mkdirSync(join(repo, "app/tickets"), { recursive: true });
  writeFileSync(join(repo, "app/tickets/REZ-101.md"), "# REZ-101\n");
  git("add", "."); git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD").trim();
  mkdirSync(join(repo, ".plans")); mkdirSync(join(repo, ".claude"));
  writeFileSync(join(repo, ".plans/REZ-101.md"), "# Plan\n");
  writeFileSync(join(repo, ".plans/REZ-101-review.md"), "# Review\n");
  writeFileSync(join(repo, ".claude/settings.json"), '{"hooks":{}}');
  git("add", "."); git("commit", "-qm", "head");

  // Atrapa claude: zapisuje argumenty i stan katalogu, zwraca werdykt w stream-json.
  const bin = join(mkdtempSync(join(tmpdir(), "bin-")), "claude");
  const log = join(dirname(bin), "log.json");
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require("fs");
fs.writeFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), settings: fs.readFileSync(".claude/settings.json", "utf8"), hasPlan: fs.existsSync(".plans/REZ-101.md") }));
console.log(JSON.stringify({ type: "result", result: "", is_error: false, total_cost_usd: 0.05, duration_ms: 10, num_turns: 2, structured_output: { verdict: "changes", summary: "ok", findings: [{ severity: "major", issue: "x" }] } }));
`);
  chmodSync(bin, 0o755);
  const out = join(repo, "..", `plan-${Date.now()}.json`);
  execFileSync("node", [join(ROOT, "scripts/agent-review.mjs"), "--kind", "plan", "--repo", repo, "--base", base, "--json", out], { env: { ...process.env, CLAUDE_BIN: bin } });
  const result = JSON.parse(readFileSync(out, "utf8")).results;
  assert.equal(result.length, 1, "review tylko planu, nie pliku -review");
  assert.equal(result[0].verdict, "changes");
  assert.equal(result[0].ticketFound, true);
  const call = JSON.parse(readFileSync(log, "utf8"));
  assert.ok(call.args.includes("--bare"));
  assert.ok(call.args.includes("--append-system-prompt-file"));
  assert.equal(call.args[call.args.indexOf("--allowedTools") + 1], "Read,Grep,Glob");
  assert.ok(call.args.at(-1).includes("app/tickets/REZ-101.md"), "ścieżka ticketu w prompcie");
  assert.ok(!JSON.parse(call.settings).hooks && JSON.parse(call.settings).disableAllHooks && JSON.parse(call.settings).permissions.deny.length > 0, "ustawienia z PR-a zastąpione regułami deny");
  assert.ok(call.hasPlan);
});

test("run-eval: tryb przed/po, output @diff, .git poza katalogiem agenta, bez sekretów w git", () => {
  const tmp = mkdtempSync(join(tmpdir(), "eval-"));
  // Dwie wersje skilla z jednym przypadkiem @diff.
  const cases = "cases:\n  - id: diff-case\n    fixture: mini-app\n    with_skills: [rez-plan]\n    prompt: zmień kod\n    output: \"@diff\"\n    checks:\n      - type: contains\n        value: \"+++ b/src/added.ts\"\n    rubric: [r]\n  - id: second\n    fixture: mini-app\n    prompt: druga\n    rubric: [r]\n";
  for (const v of ["base", "cand"]) {
    mkdirSync(join(tmp, v, "demo-skill", "evals"), { recursive: true });
    writeFileSync(join(tmp, v, "demo-skill", "SKILL.md"), `---\nname: demo-skill\ndescription: x\nallowed-tools: Bash(dotnet test:*), Bash(npm test:*), Bash(git diff:*), Bash(git status:*)\n---\n${v}\n`);
    writeFileSync(join(tmp, v, "demo-skill", "evals", "cases.yaml"), cases);
  }
  const bin = join(tmp, "claude");
  const log = join(tmp, "calls.log");
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require("fs");
const args = process.argv.slice(2);
if (args.includes("--json-schema")) {
  const crit = [{ criterion: 1, points: 2, reason: "ok" }];
  console.log(JSON.stringify({ type: "result", result: "", is_error: false, total_cost_usd: 0.01, structured_output: { A: crit, B: crit } }));
} else {
  const dir = ".claude/skills/demo-skill";
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ gitInWork: fs.existsSync(".git"), adapter: fs.readFileSync(dir + "/SKILL.md", "utf8"), skill: fs.readFileSync(dir + "/.eval-instructions.md", "utf8").trim(), helper: fs.existsSync(".claude/skills/rez-plan/SKILL.md"), helperEvals: fs.existsSync(".claude/skills/rez-plan/evals") }) + "\\n");
  fs.writeFileSync("src/added.ts", "export const x = 1;\\n");
  console.log(JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Skill", input: { skill: "demo-skill" } }] } }));
  console.log(JSON.stringify({ type: "result", result: "gotowe", is_error: false, total_cost_usd: 0.02, usage: { input_tokens: 1, output_tokens: 1 } }));
}
`);
  chmodSync(bin, 0o755);
  const out = join(tmp, "out.json");
  execFileSync("node", [join(ROOT, "scripts/run-eval.mjs"), join(tmp, "cand", "demo-skill"), "--baseline", join(tmp, "base", "demo-skill"), "--case", "diff-case", "--json", out],
    { env: { ...process.env, CLAUDE_BIN: bin, RUNNER_TEMP: tmp, PR_DIR: join(tmp, "cand") }, encoding: "utf8" });
  const r = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(r.mode, "baseline");
  assert.equal(r.cases[0].status, "ok");
  assert.equal(r.cases[0].reference.variant, "baseline");
  assert.equal(r.cases[0].checks.candidate[0].passed, true, "diff zawiera nowy plik");
  const calls = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(calls.map((c) => c.skill), ["cand", "base"], "kandydat z PR-a, baseline z bazy");
  for (const { adapter } of calls) assert.doesNotMatch(adapter, /^allowed-tools:/m);
  assert.ok(calls.every((c) => !c.gitInWork), ".git nie leży w katalogu agenta");
  assert.ok(calls.every((c) => c.helper && !c.helperEvals), "with_skills instaluje rez-plan bez evals/ w obu wariantach");
});

test("lint: dowiązanie symboliczne w skillu blokuje", async () => {
  const { symlinkSync } = await import("node:fs");
  const { spawnSync } = await import("node:child_process");
  const dir = join(mkdtempSync(join(tmpdir(), "skill-")), "abc");
  mkdirSync(join(dir, "evals"), { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), "---\nname: abc\ndescription: Testowy skill, który robi coś konkretnego. Użyj, gdy trzeba.\n---\n");
  writeFileSync(join(dir, "evals", "cases.yaml"), readFileSync(join(ROOT, "plugins/rezerwo-skills/skills/pr-description/evals/cases.yaml"), "utf8"));
  symlinkSync("/etc/hosts", join(dir, "ref.md"));
  const res = spawnSync("node", [join(ROOT, "scripts/lint-skill.mjs"), dir], { encoding: "utf8" });
  assert.equal(res.status, 1);
  assert.match(res.stdout, /contract-symlink/);
});
