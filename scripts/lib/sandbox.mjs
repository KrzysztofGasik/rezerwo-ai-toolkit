import { lstatSync, mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

/** Katalog bazowy na kopie: $RUNNER_TEMP w CI, systemowy tmp lokalnie. */
export function workRoot() {
  const base = process.env.RUNNER_TEMP || tmpdir();
  const root = join(base, "skill-runs");
  mkdirSync(root, { recursive: true });
  return root;
}

export function makeWorkDir(label) {
  return mkdtempSync(join(workRoot(), `${label}-`));
}

/**
 * Reguły deny zapisywane w kopii jako .claude/settings.json.
 * Blokują odczyt środowiska procesu, sekretów użytkownika i checkoutów repo
 * oraz edycję konfiguracji agenta w kopii.
 */
export function denyRules() {
  const rules = [
    "Read(//proc/**)",
    "Read(//sys/**)",
    "Read(//dev/**)",
    "Read(//etc/**)",
    "Read(~/.ssh/**)",
    "Read(~/.aws/**)",
    "Read(~/.config/**)",
    "Read(~/.claude/**)",
    "Read(~/.claude.json)",
    "Read(~/.npmrc)",
    "Read(~/.gitconfig)",
    "Read(**/.env)",
    "Read(**/.env.*)",
    "Edit(./**/.claude/**)",
    "Write(./**/.claude/**)",
    "Edit(./.claude/**)",
    "Write(./.claude/**)",
    "Edit(./**/.mcp.json)",
    "Write(./**/.mcp.json)",
  ];
  // Checkouty repo w CI (zaufany i z PR-a) – model nie ma ich czytać.
  for (const p of [process.env.GITHUB_WORKSPACE, process.env.TRUSTED_DIR, process.env.PR_DIR]) {
    if (p) rules.push(`Read(/${p.startsWith("/") ? p : "/" + p}/**)`);
  }
  if (process.env.RUNNER_TEMP) rules.push(`Read(/${process.env.RUNNER_TEMP}/_runner_file_commands/**)`);
  return rules;
}

export function writeAgentSettings(dir) {
  mkdirSync(join(dir, ".claude"), { recursive: true });
  writeFileSync(
    join(dir, ".claude", "settings.json"),
    JSON.stringify({ disableAllHooks: true, disableSkillShellExecution: true, disableBundledSkills: true, permissions: { deny: denyRules() } }, null, 2) + "\n",
  );
}

export function copyDir(src, dest) {
  cpSync(src, dest, { recursive: true, filter: (path) => !lstatSync(path).isSymbolicLink() });
}

export function cleanup(dir) {
  if (!process.env.KEEP_RUNS) rmSync(dir, { recursive: true, force: true });
}

export { homedir };
