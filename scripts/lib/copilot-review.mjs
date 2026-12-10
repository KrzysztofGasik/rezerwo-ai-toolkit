import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { workRoot } from "./sandbox.mjs";

export function reviewNameAllowed(name) {
  return !["..", ".git", "node_modules", ".claude", ".github", ".copilot", ".mcp.json", ".env"].includes(name) && !name.startsWith(".env.");
}

// Every balanced top-level `{...}` in the text, string-aware; the model may wrap JSON in prose or fences,
// and the CLI hard-wraps long lines, so a raw newline inside a JSON string is read as a space.
function jsonObjects(text) {
  const out = [];
  for (let i = text.indexOf("{"); i !== -1; i = text.indexOf("{", i + 1)) {
    let depth = 0, inString = false, escaped = false, json = "";
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (inString) {
        if (escaped) escaped = false; else if (c === "\\") escaped = true; else if (c === '"') inString = false;
        json += c === "\n" || c === "\r" ? (c === "\n" ? " " : "") : c;
        continue;
      }
      json += c;
      if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try { out.push(JSON.parse(json)); i = j; } catch { /* not JSON, try the next brace */ }
        break;
      }
    }
  }
  return out;
}

function normalizeVerdict(value, schema) {
  const rules = schema.properties;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const verdict = typeof value.verdict === "string" ? value.verdict.trim().toLowerCase() : null;
  if (!rules.verdict.enum.includes(verdict) || typeof value.summary !== "string" || !Array.isArray(value.findings)) return null;
  const severities = rules.findings.items.properties.severity.enum;
  const findings = [];
  for (const f of value.findings.slice(0, rules.findings.maxItems)) {
    const severity = typeof f?.severity === "string" ? f.severity.trim().toLowerCase() : null;
    if (!severities.includes(severity) || typeof f.issue !== "string") return null;
    findings.push({ severity, where: typeof f.where === "string" ? f.where : null, issue: f.issue });
  }
  return { verdict, summary: value.summary, findings };
}

export function parseCopilotVerdict(text, schema) {
  const candidates = jsonObjects(String(text ?? ""));
  for (let i = candidates.length - 1; i >= 0; i--) {
    const value = normalizeVerdict(candidates[i], schema);
    if (value) return value;
  }
  return null;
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
      if (!structured) {
        subtype = "Copilot nie zwrócił poprawnego werdyktu JSON";
        console.error(`Copilot stdout (pierwsze 2000 znaków):\n${String(stdout).slice(0, 2000)}`);
      }
    }
  } catch (error) {
    if (error.killed) subtype = "limit czasu";
    console.error(`Copilot CLI: kod ${error.code ?? "?"}\n${String(error.stderr ?? "").slice(0, 2000)}`);
  } finally {
    try { usage = JSON.parse(readFileSync(usageFile, "utf8")); } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    } finally { rmSync(home, { recursive: true, force: true }); }
  }
  return { structured, subtype, model, durationMs: Date.now() - start, numTurns: usage ? 1 : numTurns, costUsd: null,
    premiumRequests: usage?.totalPremiumRequestCost ?? null, aiCredits: usage?.totalAiCredits ?? (usage?.totalNanoAiu == null ? null : usage.totalNanoAiu / 1e9) };
}
