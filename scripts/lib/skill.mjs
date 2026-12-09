import { lstatSync, readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, basename, resolve } from "node:path";
import YAML from "yaml";

/** Dzieli SKILL.md na frontmatter (obiekt) i treść. */
export function parseSkillFile(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { frontmatter: null, body: text, error: "Brak frontmattera YAML między liniami ---" };
  try {
    const frontmatter = YAML.parse(match[1]) ?? {};
    return { frontmatter, body: match[2], error: null };
  } catch (e) {
    return { frontmatter: null, body: match[2], error: `Niepoprawny YAML we frontmatterze: ${e.message}` };
  }
}

export function loadSkill(dir) {
  const abs = resolve(dir);
  const skillPath = join(abs, "SKILL.md");
  const name = basename(abs);
  if (!existsSync(skillPath)) return { dir: abs, name, missing: true };
  const text = readFileSync(skillPath, "utf8");
  return { dir: abs, name, text, ...parseSkillFile(text) };
}

export function loadCases(dir) {
  const casesPath = join(resolve(dir), "evals", "cases.yaml");
  if (!existsSync(casesPath)) return { cases: null, error: "Brak pliku evals/cases.yaml" };
  try {
    const doc = YAML.parse(readFileSync(casesPath, "utf8"));
    return { cases: doc?.cases ?? null, error: doc?.cases ? null : "Brak klucza cases" };
  } catch (e) {
    return { cases: null, error: `Niepoprawny YAML w cases.yaml: ${e.message}` };
  }
}

/** Wszystkie pliki w katalogu skilla (ścieżki względne). */
export function listFiles(dir, prefix = "") {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const rel = prefix ? `${prefix}/${entry}` : entry;
    const abs = join(dir, entry);
    const st = lstatSync(abs, { throwIfNoEntry: false });
    if (!st) continue;
    if (st.isSymbolicLink()) { out.push({ rel, abs, dir: false, symlink: true, mode: 0, size: 0 }); continue; }
    if (st.isDirectory()) out.push({ rel, abs, dir: true }, ...listFiles(abs, rel));
    else out.push({ rel, abs, dir: false, mode: st.mode, size: st.size });
  }
  return out;
}
