import { spawn } from "node:child_process";

/**
 * Uruchamia `claude -p` i zbiera wynik ze strumienia stream-json.
 * Zwraca pola z końcowego zdarzenia `result` oraz listę wywołanych skilli.
 */
export function runClaude({ prompt, cwd, model, allowedTools, maxBudgetUsd, jsonSchema, timeoutMs = 300_000, env = {}, bare = false, appendSystemPromptFile = null, settings = null }) {
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--setting-sources", bare ? "" : "project",
    "--no-session-persistence",
    "--strict-mcp-config",
    "--tools", allowedTools.map((tool) => tool.split("(", 1)[0]).join(","),
    "--disallowedTools", "Bash,WebFetch,WebSearch,NotebookEdit,Task,Agent",
  ];
  // --bare: bez hooków, pluginów, MCP i automatycznego CLAUDE.md – dla agenta na niezaufanym kodzie.
  if (bare) args.push("--bare");
  // Reguły deny podane wprost – nie zależą od tego, czy tryb wczyta ustawienia projektu.
  if (settings) args.push("--settings", JSON.stringify(settings));
  if (appendSystemPromptFile) args.push("--append-system-prompt-file", appendSystemPromptFile);
  if (allowedTools.length) args.push("--allowedTools", allowedTools.join(","));
  if (model) args.push("--model", model);
  if (maxBudgetUsd) args.push("--max-budget-usd", String(maxBudgetUsd));
  if (jsonSchema) args.push("--json-schema", JSON.stringify(jsonSchema));

  args.push("--", prompt);
  const bin = process.env.CLAUDE_BIN || "claude";
  return new Promise((resolve) => {
    const child = spawn(bin, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let buffer = "";
    let stderr = "";
    const skillsInvoked = [];
    const toolsUsed = [];
    const deniedTools = [];
    let result = null;

    const handleLine = (line) => {
      if (!line.trim()) return;
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (event.type === "assistant") {
        for (const block of event.message?.content ?? []) {
          if (block.type !== "tool_use") continue;
          toolsUsed.push(block.name);
          if (block.name === "Skill") {
            const skillName = block.input?.skill ?? block.input?.command ?? block.input?.name;
            if (skillName) skillsInvoked.push(String(skillName));
          }
        }
      }
      if (event.type === "result") result = event;
      if (Array.isArray(event.permission_denials)) {
        for (const d of event.permission_denials) deniedTools.push(d.tool_name ?? d.toolName ?? "unknown");
      }
    };

    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString();
      let idx;
      while ((idx = buffer.indexOf("\n")) >= 0) {
        handleLine(buffer.slice(0, idx));
        buffer = buffer.slice(idx + 1);
      }
    });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });

    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (buffer.trim()) handleLine(buffer);
      resolve({
        exitCode: code,
        ok: Boolean(result) && !result.is_error,
        result: result?.result ?? "",
        structured: result?.structured_output ?? null,
        isError: result ? Boolean(result.is_error) : true,
        subtype: result?.subtype ?? "no_result",
        costUsd: result?.total_cost_usd ?? 0,
        durationMs: result?.duration_ms ?? 0,
        numTurns: result?.num_turns ?? 0,
        usage: result?.usage ?? null,
        modelUsage: result?.modelUsage ?? null,
        skillsInvoked,
        toolsUsed,
        deniedTools,
        // stderr skracamy i nie wypisujemy w CI w całości (sekcja 8 specyfikacji)
        stderrTail: stderr.slice(-500),
      });
    });
  });
}
