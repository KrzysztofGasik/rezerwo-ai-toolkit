#!/usr/bin/env node
import { lstatSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parseSkillFile } from "./lib/skill.mjs";

const [checkout, output] = process.argv.slice(2);
const root = resolve(checkout);
const errors = [];
const metadata = new Set(["name", "description", "allowed-tools"]);
const tools = /^(?:Skill|Read|Grep|Glob|Write|Edit)$/;

function validate(path) {
  const st = lstatSync(path);
  const rel = relative(root, path);
  if (st.isSymbolicLink() || rel.split("/").some((part) => part.startsWith("."))) {
    throw new Error(`Niedozwolone dowiązanie lub ukryta ścieżka: ${rel}`);
  }
  if (st.isDirectory()) {
    for (const name of readdirSync(path)) validate(join(path, name));
    return;
  }
  if (!st.isFile() || st.mode & 0o111 || !/\.(md|ya?ml)$/i.test(rel) || /(?:^|\/)claude(?:\.local)?\.md$/i.test(rel)) {
    throw new Error(`Dozwolone są tylko niewykonywalne pliki Markdown i YAML bez konfiguracji Claude: ${rel}`);
  }
  const text = readFileSync(path, "utf8");
  if (/!\s*`|`{3,}\s*!/.test(text)) throw new Error(`Niedozwolone polecenie dynamiczne: ${rel}`);
  if (!rel.endsWith("/SKILL.md")) return;
  const { frontmatter: fm, error } = parseSkillFile(text);
  if (error || typeof fm?.name !== "string" || typeof fm.description !== "string") {
    throw new Error(`Niepoprawny frontmatter: ${rel}`);
  }
  for (const field of Object.keys(fm)) {
    if (!metadata.has(field)) throw new Error(`Niedozwolone pole frontmattera (dozwolone tylko metadane i bezpieczne narzędzia): ${rel}`);
  }
  if (Object.hasOwn(fm, "allowed-tools")) {
    const list = Array.isArray(fm["allowed-tools"]) ? fm["allowed-tools"] : [fm["allowed-tools"]];
    if (list.some((item) => typeof item !== "string" || item.split(/[\s,]+/).filter(Boolean).some((name) => !tools.test(name)))) {
      throw new Error(`Niedozwolone narzędzie w allowed-tools: ${rel}`);
    }
  }
}

for (const skill of JSON.parse(process.env.SKILLS)) {
  try {
    if (!/^plugins\/[a-z0-9-]+\/skills\/[a-z0-9-]+$/.test(skill)) throw new Error("Niepoprawna ścieżka skilla");
    let dir = root;
    for (const part of skill.split("/")) {
      dir = join(dir, part);
      if (!lstatSync(dir).isDirectory()) throw new Error(`Ścieżka skilla nie jest katalogiem lub zawiera dowiązanie: ${skill}`);
    }
    if (!lstatSync(join(dir, "SKILL.md")).isFile()) throw new Error(`Brak zwykłego pliku SKILL.md: ${skill}`);
    validate(dir);
  } catch (e) {
    const reason = e.code ? `Nie można odczytać skilla: ${skill}` : e.message;
    errors.push(reason);
    console.error(`✖ ${JSON.stringify(reason)}`);
  }
}
if (errors.length) {
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(errors));
  process.exitCode = 1;
}
