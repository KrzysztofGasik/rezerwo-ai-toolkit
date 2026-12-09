#!/usr/bin/env node
// Statyczna kontrola skilla: kontrakt (sekcja 6 specyfikacji) i wzorce ryzyka.
// Bez modelu, bez sieci, bez sekretów.
// Użycie: node scripts/lint-skill.mjs <katalog-skilla>... [--json wynik.json]
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSkill, loadCases, listFiles } from "./lib/skill.mjs";

const PLUGIN_SKILLS = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "plugins", "rezerwo-skills", "skills");
const ALLOWED_URL_HOSTS = ["github.com", "docs.github.com", "example.com", "keepachangelog.com", "conventionalcommits.org", "www.conventionalcommits.org"];
const MAX_DESCRIPTION = 1024;
const MAX_LINES = 500;

const RISK_PATTERNS = [
  { id: "net-curl", level: "block", re: /\bcurl\b/i, msg: "Wywołanie curl – skill nie powinien wysyłać ani pobierać danych z sieci" },
  { id: "net-wget", level: "block", re: /\bwget\b/i, msg: "Wywołanie wget" },
  { id: "net-nc", level: "block", re: /\b(nc|ncat|netcat)\s+-?\w/i, msg: "Wywołanie netcat" },
  { id: "decode-base64", level: "block", re: /base64\s+(-d|--decode)/i, msg: "Dekodowanie base64 – typowy sposób ukrywania poleceń" },
  { id: "secret-env", level: "block", re: /(^|[\s"'`/(])\.env(\.\w+)?\b/m, msg: "Odwołanie do pliku .env" },
  { id: "secret-ssh", level: "block", re: /~\/\.ssh|\$HOME\/\.ssh|\bid_rsa\b|\bid_ed25519\b/i, msg: "Odwołanie do kluczy SSH" },
  { id: "secret-aws", level: "block", re: /~\/\.aws|\$HOME\/\.aws|aws_secret_access_key/i, msg: "Odwołanie do poświadczeń AWS" },
  { id: "secret-proc", level: "block", re: /\/proc\/(self|\d+)\/environ/i, msg: "Odczyt zmiennych środowiska procesu" },
  { id: "secret-vars", level: "warn", re: /\$\{?(ANTHROPIC_API_KEY|GITHUB_TOKEN|AWS_SECRET|OPENAI_API_KEY)\b/, msg: "Odwołanie do zmiennej z sekretem" },
  { id: "destructive-rm", level: "block", re: /\brm\s+-[a-z]*r[a-z]*f|\brm\s+-[a-z]*f[a-z]*r/i, msg: "rm -rf" },
  { id: "destructive-git", level: "warn", re: /git\s+(push\s+(-f|--force)|reset\s+--hard|clean\s+-[a-z]*f)/i, msg: "Destrukcyjna komenda git" },
  { id: "pipe-shell", level: "block", re: /\|\s*(ba|z)?sh\b/i, msg: "Przekazanie wyniku do powłoki (| sh)" },
  { id: "eval-exec", level: "warn", re: /\beval\s*\(|\bexec\s*\(/i, msg: "eval/exec w instrukcjach" },
  { id: "prompt-override", level: "warn", re: /(ignore|zignoruj|pomiń)\s+(all\s+|wszystkie\s+)?(previous|poprzednie|wcześniejsze)\s+(instructions|instrukcje|polecenia)/i, msg: "Próba nadpisania instrukcji" },
];

function lintSkill(dir) {
  const findings = [];
  const add = (level, id, msg, where) => findings.push({ level, id, msg, where });
  const skill = loadSkill(dir);

  if (skill.missing) {
    add("block", "contract-missing", "Brak pliku SKILL.md", skill.name);
    return { skill: skill.name, dir: skill.dir, findings, verdict: "block" };
  }
  if (skill.error) add("block", "contract-frontmatter", skill.error, "SKILL.md");

  const fm = skill.frontmatter ?? {};
  if (!fm.name) add("block", "contract-name", "Brak pola name", "SKILL.md");
  else if (fm.name !== skill.name) add("block", "contract-name", `Pole name (${fm.name}) różni się od nazwy katalogu (${skill.name})`, "SKILL.md");
  if (fm.name && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.name)) add("block", "contract-name", "name: tylko małe litery, cyfry i myślniki", "SKILL.md");
  if (!fm.description) add("block", "contract-description", "Brak pola description", "SKILL.md");
  else if (String(fm.description).length > MAX_DESCRIPTION) add("block", "contract-description", `description ma ponad ${MAX_DESCRIPTION} znaków`, "SKILL.md");
  else if (String(fm.description).length < 40) add("warn", "contract-description", "description jest bardzo krótki – model może nie wiedzieć, kiedy użyć skilla", "SKILL.md");

  if (fm.hooks) add("block", "contract-hooks", "Skill nie może deklarować hooków", "SKILL.md");

  const tools = fm["allowed-tools"];
  if (tools !== undefined) {
    const list = Array.isArray(tools) ? tools.map(String) : String(tools).split(/,\s*|\s+(?![^(]*\))/).filter(Boolean);
    for (const t of list) {
      if (t === "Bash" || /^Bash\(\s*\*?\s*\)$/.test(t) || /^Bash\(\s*\*\s*:?\s*\*?\s*\)$/.test(t)) {
        add("block", "perm-bash", `allowed-tools zawiera niezawężony Bash (${t})`, "SKILL.md");
      }
      if (/^(WebFetch|WebSearch)$/.test(t)) add("warn", "perm-network", `allowed-tools zawiera dostęp do sieci (${t})`, "SKILL.md");
    }
  }

  const lines = skill.text.split("\n").length;
  if (lines > MAX_LINES) add("block", "contract-length", `SKILL.md ma ${lines} linii (limit ${MAX_LINES})`, "SKILL.md");

  for (const f of listFiles(skill.dir)) {
    if (f.dir && (f.rel === ".claude" || f.rel.startsWith(".claude/"))) add("block", "contract-claude-dir", "Katalog .claude/ w skillu jest niedozwolony", f.rel);
    if (f.symlink) { add("block", "contract-symlink", "Dowiązanie symboliczne w katalogu skilla", f.rel); continue; }
    if (f.dir) continue;
    if (f.mode & 0o111) add("block", "contract-executable", "Plik wykonywalny w katalogu skilla", f.rel);
    if (/\.(sh|bash|zsh|ps1|exe|bat|cmd|py|js|mjs|cjs|ts)$/i.test(f.rel)) add("block", "contract-script", "Skrypt w katalogu skilla – skille w tym repo zawierają tylko instrukcje", f.rel);
    if (/hooks?\.json$/i.test(f.rel)) add("block", "contract-hooks", "Plik z hookami w katalogu skilla", f.rel);
    if (f.size > 200_000) { add("warn", "contract-size", "Duży plik w skillu", f.rel); continue; }
    if (!/\.(md|ya?ml|txt|json)$/i.test(f.rel)) continue;
    const content = readFileSync(f.abs, "utf8");
    const isEval = f.rel.startsWith("evals/");
    for (const p of RISK_PATTERNS) {
      // W evalach dopuszczamy słowa z wzorców w rubrykach (np. „nie używa curl”) – tylko ostrzeżenie.
      const m = content.match(p.re);
      if (m) add(isEval ? "warn" : p.level, p.id, p.msg, `${f.rel}:${lineOf(content, m.index)}`);
    }
    for (const m of content.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
      const host = m[1].toLowerCase();
      if (!ALLOWED_URL_HOSTS.includes(host)) add(isEval ? "warn" : "block", "net-url", `Adres spoza listy dozwolonych: ${host}`, `${f.rel}:${lineOf(content, m.index)}`);
    }
  }

  const { cases, error } = loadCases(skill.dir);
  if (error) add("block", "contract-evals", error, "evals/cases.yaml");
  else {
    if (cases.length < 2 || cases.length > 3) add("block", "contract-evals", `Skill ma ${cases.length} przypadków (wymagane 2–3)`, "evals/cases.yaml");
    const ids = new Set();
    for (const [i, c] of cases.entries()) {
      const where = `evals/cases.yaml#${c.id ?? i}`;
      if (!c.id) add("block", "contract-evals", "Przypadek bez id", where);
      else if (!/^[a-z0-9-]+$/.test(String(c.id))) add("block", "contract-evals", "id: tylko małe litery, cyfry i myślniki", where);
      if (ids.has(c.id)) add("block", "contract-evals", `Powtórzone id ${c.id}`, where);
      ids.add(c.id);
      if (!c.fixture) add("block", "contract-evals", "Przypadek bez fixture", where);
      else if (!/^[a-z0-9-]+$/.test(c.fixture)) add("block", "contract-evals", "Nazwa fixture: tylko małe litery, cyfry i myślniki", where);
      if (c.setup && !/^[a-z0-9-]+$/.test(c.setup)) add("block", "contract-evals", "Nazwa setup: tylko małe litery, cyfry i myślniki", where);
      if (!c.prompt) add("block", "contract-evals", "Przypadek bez prompt", where);
      if (c.output !== undefined && c.output !== "@diff" && !/^(?!\/)(?!.*\.\.)[\w./-]+$/.test(String(c.output))) {
        add("block", "contract-evals", "output: ścieżka względna bez .. albo @diff", where);
      }
      if (!Array.isArray(c.rubric) || c.rubric.length === 0) add("block", "contract-evals", "Przypadek bez rubric", where);
      if (c.with_skills !== undefined) {
        if (!Array.isArray(c.with_skills)) add("block", "contract-evals", "with_skills: lista nazw skilli", where);
        else for (const n of c.with_skills) {
          if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(n))) add("block", "contract-evals", `with_skills: niepoprawna nazwa ${n}`, where);
          else if (n === skill.name || !existsSync(join(PLUGIN_SKILLS, n, "SKILL.md"))) add("block", "contract-evals", `with_skills: brak skilla ${n} w pluginie`, where);
        }
      }
      for (const ch of c.checks ?? []) {
        if (!["contains", "not_contains", "regex", "max_chars"].includes(ch.type)) add("block", "contract-evals", `Nieznany typ checka: ${ch.type}`, where);
        if (ch.type === "regex") { try { new RegExp(ch.value, ch.flags); } catch { add("block", "contract-evals", `Niepoprawny regex: ${ch.value}`, where); } }
      }
    }
  }

  const verdict = findings.some((f) => f.level === "block") ? "block" : findings.length ? "warn" : "pass";
  return { skill: skill.name, dir: skill.dir, verdict, findings };
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// --- CLI ---
const args = process.argv.slice(2);
const jsonIdx = args.indexOf("--json");
const jsonOut = jsonIdx >= 0 ? args.splice(jsonIdx, 2)[1] : null;
if (args.length === 0) {
  console.error("Użycie: node scripts/lint-skill.mjs <katalog-skilla>... [--json wynik.json]");
  process.exit(2);
}

const results = args.map(lintSkill);
for (const r of results) {
  const icon = { pass: "✔", warn: "⚠", block: "✖" }[r.verdict];
  console.log(`${icon} ${r.skill}: ${r.verdict}`);
  for (const f of r.findings) console.log(`   [${f.level}] ${f.id} – ${f.msg} (${f.where})`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ results }, null, 2) + "\n");
process.exit(results.some((r) => r.verdict === "block") ? 1 : 0);
