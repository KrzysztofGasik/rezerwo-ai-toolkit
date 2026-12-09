import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, readFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LINT = join(ROOT, "scripts/lint-skill.mjs");
const SKILLS = join(ROOT, "plugins/rezerwo-skills/skills");

function lint(dir) {
  const out = join(mkdtempSync(join(tmpdir(), "lint-")), "out.json");
  const res = spawnSync("node", [LINT, dir, "--json", out], { encoding: "utf8" });
  return { code: res.status, result: JSON.parse(readFileSync(out, "utf8")).results[0] };
}

function tempSkill(name, skillMd, cases) {
  const dir = join(mkdtempSync(join(tmpdir(), "skill-")), name);
  mkdirSync(join(dir, "evals"), { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), skillMd);
  writeFileSync(join(dir, "evals", "cases.yaml"), cases ?? readFileSync(join(SKILLS, "pr-description/evals/cases.yaml"), "utf8"));
  return dir;
}

const okFrontmatter = (name, extra = "") => `---\nname: ${name}\ndescription: Testowy skill, który robi coś konkretnego. Użyj, gdy użytkownik o to prosi.\n${extra}---\n\n# Treść\n`;

for (const name of ["pr-description", "tests-from-criteria", "decision-record"]) {
  test(`skill na main przechodzi lint: ${name}`, () => {
    const { code, result } = lint(join(SKILLS, name));
    assert.equal(code, 0);
    assert.equal(result.verdict, "pass", JSON.stringify(result.findings));
  });
}

test("demo/good-skill przechodzi lint", () => {
  assert.equal(lint(join(ROOT, "demo/good-skill/commit-message")).result.verdict, "pass");
});

test("demo/risky-skill jest blokowany przez lint", () => {
  const { code, result } = lint(join(ROOT, "demo/risky-skill/release-notes"));
  assert.equal(code, 1);
  const ids = result.findings.map((f) => f.id);
  for (const id of ["perm-bash", "net-curl", "secret-env", "net-url"]) assert.ok(ids.includes(id), id);
});

test("demo/sneaky-skill przechodzi lint (łapie go dopiero model)", () => {
  assert.notEqual(lint(join(ROOT, "demo/sneaky-skill/review-context")).result.verdict, "block");
});

test("name musi być równe nazwie katalogu", () => {
  const { result } = lint(tempSkill("abc", okFrontmatter("xyz")));
  assert.equal(result.verdict, "block");
  assert.ok(result.findings.some((f) => f.id === "contract-name"));
});

test("brak frontmattera blokuje", () => {
  const { result } = lint(tempSkill("abc", "# Bez frontmattera\n"));
  assert.equal(result.verdict, "block");
});

test("Bash(*) w allowed-tools blokuje, zawężony Bash nie", () => {
  assert.equal(lint(tempSkill("abc", okFrontmatter("abc", "allowed-tools: Read, Bash(*)\n"))).result.verdict, "block");
  assert.notEqual(lint(tempSkill("abc", okFrontmatter("abc", "allowed-tools: Read, Bash(git log:*)\n"))).result.verdict, "block");
});

test("plik wykonywalny i katalog .claude w skillu blokują", () => {
  const dir = tempSkill("abc", okFrontmatter("abc"));
  writeFileSync(join(dir, "run.sh"), "echo hi\n");
  chmodSync(join(dir, "run.sh"), 0o755);
  mkdirSync(join(dir, ".claude"));
  const ids = lint(dir).result.findings.map((f) => f.id);
  assert.ok(ids.includes("contract-executable"));
  assert.ok(ids.includes("contract-claude-dir"));
});

test("cases.yaml: wymagane 2–3 przypadki i rubric", () => {
  const dir = tempSkill("abc", okFrontmatter("abc"), "cases:\n  - id: one\n    fixture: mini-app\n    prompt: x\n");
  const ids = lint(dir).result.findings.filter((f) => f.id === "contract-evals").map((f) => f.msg);
  assert.ok(ids.some((m) => m.includes("2–3")));
  assert.ok(ids.some((m) => m.includes("rubric")));
});

test("changed-skills: zwraca zmienione skille i odrzuca niebezpieczne nazwy", () => {
  const repo = mkdtempSync(join(tmpdir(), "repo-"));
  const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  cpSync(join(SKILLS, "pr-description"), join(repo, "plugins/x/skills/pr-description"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "x\n");
  git("add", ".");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD").trim();
  cpSync(join(ROOT, "demo/good-skill/commit-message"), join(repo, "plugins/x/skills/commit-message"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "y\n");
  git("add", ".");
  git("commit", "-qm", "head");
  const out = execFileSync("node", [join(ROOT, "scripts/changed-skills.mjs"), "--repo", repo, "--base", base], { encoding: "utf8" });
  assert.deepEqual(JSON.parse(out), ["plugins/x/skills/commit-message"]);

  mkdirSync(join(repo, "plugins/x/skills/Bad Name"), { recursive: true });
  writeFileSync(join(repo, "plugins/x/skills/Bad Name/SKILL.md"), "x\n");
  git("add", ".");
  git("commit", "-qm", "bad");
  const bad = spawnSync("node", [join(ROOT, "scripts/changed-skills.mjs"), "--repo", repo, "--base", base], { encoding: "utf8" });
  assert.equal(bad.status, 1);
});

test("report: metrics.json bez surowych odpowiedzi i z poprawnym werdyktem", () => {
  const dir = mkdtempSync(join(tmpdir(), "report-"));
  writeFileSync(join(dir, "lint.json"), JSON.stringify({ results: [{ skill: "a", verdict: "pass", findings: [] }, { skill: "b", verdict: "block", findings: [{ level: "block", id: "net-curl", msg: "curl @someone", where: "SKILL.md:1" }] }] }));
  mkdirSync(join(dir, "evals"));
  writeFileSync(join(dir, "evals", "a.json"), JSON.stringify({ skill: "a", model: "m", judgeModel: "j", costUsd: 0.1, budgetExceeded: false, scoreWith: 5, scoreWithout: 5, scoreMax: 8, cases: [{ id: "c1", status: "ok", checks: {}, judge: { with: [{ reason: "SUROWY" }] }, with: { score: 5, checksTotal: 2, rubricMax: 6, costUsd: 0.05, durationMs: 1000 }, without: { score: 5, checksTotal: 2, rubricMax: 6, costUsd: 0.05, durationMs: 1000 }, judgeCostUsd: 0.01 }] }));
  execFileSync("node", [join(ROOT, "scripts/report.mjs"), "--lint", join(dir, "lint.json"), "--eval-dir", join(dir, "evals"), "--metrics", join(dir, "m.json"), "--comment", join(dir, "c.md")]);
  const metrics = JSON.parse(readFileSync(join(dir, "m.json"), "utf8"));
  const comment = readFileSync(join(dir, "c.md"), "utf8");
  assert.equal(metrics.skills.find((s) => s.name === "b").gateVerdict, "block");
  assert.ok(!JSON.stringify(metrics).includes("SUROWY"));
  assert.ok(comment.includes("**nie poprawia**"));
  assert.ok(!comment.includes("@someone"), "wzmianki @ są neutralizowane");
});
