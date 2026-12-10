import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { workRoot } from "./sandbox.mjs";

export function reviewNameAllowed(name) {
  return !["..", ".git", "node_modules", ".claude", ".github", ".copilot", ".mcp.json", ".env"].includes(name) && !name.startsWith(".env.");
}

export function parseCopilotVerdict(text, schema) {
  try {
    const value = JSON.parse(text.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i, "$1"));
    const rules = schema.properties;
    if (!value || Object.keys(value).length !== 3 || !rules.verdict.enum.includes(value.verdict) || typeof value.summary !== "string" ||
      !Array.isArray(value.findings) || value.findings.length > rules.findings.maxItems || !value.findings.every((f) =>
        f && Object.keys(f).length === 3 && rules.findings.items.properties.severity.enum.includes(f.severity) &&
        (f.where === null || typeof f.where === "string") && typeof f.issue === "string")) return null;
    return value;
  } catch { return null; }
}

export async function runCopilot({ token, prompt, instructions, cwd, model, jsonSchema, timeoutMs }) {
  const start = Date.now();
  const maxCredits = Number(process.env.REVIEW_COPILOT_MAX_CREDITS || 1);
  const home = mkdtempSync(join(workRoot(), "copilot-"));
  const usageFile = join(home, "usage.json");
  let structured = null, subtype = "błąd Copilot CLI", usage, numTurns = 0;
  try {
    if (!Number.isFinite(maxCredits) || maxCredits <= 0) {
      subtype = "REVIEW_COPILOT_MAX_CREDITS musi być dodatni";
    } else {
      const { stdout } = await promisify(execFile)("copilot", [
        "-p", `${instructions}\n\n${prompt}\nReturn only JSON matching this schema:\n${JSON.stringify(jsonSchema)}`,
        "--silent", "--model", model, "--mode", "interactive", "--no-ask-user", "--stream", "off",
        "--trust-folder", "--no-custom-instructions", "--disable-builtin-mcps", "--no-auto-update",
        "--disallow-temp-dir", "--sync-session=off", "--available-tools", "view", "grep", "glob", "--allow-tool=read",
        "--deny-tool", "shell", "write", "--deny-url=*", "--max-ai-credits", String(maxCredits), "--usage-output-file", usageFile,
      ], { cwd, timeout: timeoutMs, killSignal: "SIGKILL", maxBuffer: 1024 * 1024,
        env: { PATH: process.env.PATH, HOME: home, COPILOT_HOME: home, COPILOT_GITHUB_TOKEN: token,
          COPILOT_ALLOW_PROCESS_SPAWN: "0", COPILOT_DISABLE_LOGIN_SHELL_ENV: "1", CI: "true" } });
      numTurns = 1;
      structured = parseCopilotVerdict(stdout, jsonSchema);
      if (!structured) subtype = "Copilot nie zwrócił poprawnego werdyktu JSON";
    }
  } catch (error) {
    if (error.killed) subtype = "limit czasu";
  } finally {
    try { usage = JSON.parse(readFileSync(usageFile, "utf8")); } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    } finally { rmSync(home, { recursive: true, force: true }); }
  }
  return { structured, subtype, model, durationMs: Date.now() - start, numTurns: usage ? 1 : numTurns, costUsd: null,
    premiumRequests: usage?.totalPremiumRequestCost ?? null, aiCredits: usage?.totalAiCredits ?? (usage?.totalNanoAiu == null ? null : usage.totalNanoAiu / 1e9) };
}
