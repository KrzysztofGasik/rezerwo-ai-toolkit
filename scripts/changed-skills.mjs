#!/usr/bin/env node
// Lista skilli zmienionych w PR-ze (istniejących w head).
// Użycie: node scripts/changed-skills.mjs --repo <checkout-pr> --base <sha> [--head <sha>]
// Wynik: JSON na stdout; w CI dodatkowo `skills` i `count` w $GITHUB_OUTPUT.
import { execFileSync } from "node:child_process";
import { existsSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (flag, def) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : def; };
const repo = resolve(opt("--repo", "."));
const base = opt("--base");
const head = opt("--head", "HEAD");
if (!base) {
  console.error("Użycie: node scripts/changed-skills.mjs --repo <katalog> --base <sha> [--head <sha>]");
  process.exit(2);
}

const files = execFileSync("git", ["diff", "--name-only", `${base}...${head}`], { cwd: repo, encoding: "utf8" })
  .split("\n").filter(Boolean);

const skills = new Set();
for (const f of files) {
  const m = f.match(/^(plugins\/[^/]+\/skills\/[^/]+)\//);
  if (m && existsSync(join(repo, m[1], "SKILL.md"))) skills.add(m[1]);
  // Skill bez SKILL.md też musi przejść przez lint (który go zablokuje).
  else if (m && existsSync(join(repo, m[1]))) skills.add(m[1]);
}
const list = [...skills].sort();
// Nazwy trafiają do ścieżek i poleceń w workflow – dopuszczamy tylko bezpieczne znaki.
const unsafe = list.filter((p) => !/^plugins\/[a-z0-9-]+\/skills\/[a-z0-9-]+$/.test(p));
if (unsafe.length) {
  console.error(`Niedozwolone znaki w ścieżce skilla (dozwolone: małe litery, cyfry, myślniki): ${unsafe.join(", ")}`);
  process.exit(1);
}
console.log(JSON.stringify(list));
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `skills=${JSON.stringify(list)}\ncount=${list.length}\n`);
}
