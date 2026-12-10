import { closeSync, lstatSync, openSync, readSync, readdirSync, realpathSync } from "node:fs";
import { isAbsolute, resolve, sep } from "node:path";
import { OPENAI_RATES } from "./review-models.mjs";

const ENDPOINT = "https://api.openai.com/v1/responses";
const PAGE_BYTES = 24 * 1024;
const PATH_TOOL = {
  type: "function",
  name: "read_path",
  description: "Read a workspace file or list a directory. Paths are relative to the review workspace; use '.' to start. Start at offset 0; if the output shows a next byte offset, use it for the next page.",
  strict: true,
  parameters: {
    type: "object",
    properties: { path: { type: "string" }, offset: { type: "integer", minimum: 0 } },
    required: ["path", "offset"],
    additionalProperties: false,
  },
};

export function reviewNameAllowed(name) {
  return !["..", ".git", "node_modules", ".claude", ".github", ".mcp.json", ".env"].includes(name) && !name.startsWith(".env.");
}

export function readReviewPath(root, { path, offset }) {
  if (typeof path !== "string" || isAbsolute(path) || !path.split(sep).every(reviewNameAllowed) || !Number.isSafeInteger(offset) || offset < 0) {
    return "Invalid workspace path or offset.";
  }
  try {
    const full = resolve(root, path);
    // The copy excludes symlinks. Check the resolved path as well, including parent components.
    if ((full !== root && !full.startsWith(root + sep)) || realpathSync(full) !== full) return "Path is outside the review workspace or is a symlink.";
    const stat = lstatSync(full);
    let buffer, size;
    if (stat.isDirectory()) {
      const entries = readdirSync(full, { withFileTypes: true });
      buffer = Buffer.from(entries.filter((e) => reviewNameAllowed(e.name) && (e.isFile() || e.isDirectory()))
        .map((e) => `${e.name}${e.isDirectory() ? "/" : ""}`).sort().join("\n"));
      size = buffer.length;
      buffer = buffer.subarray(offset, offset + PAGE_BYTES);
    } else if (stat.isFile()) {
      size = stat.size;
      buffer = Buffer.alloc(Math.min(PAGE_BYTES, Math.max(0, size - offset)));
      if (buffer.length) {
        const fd = openSync(full, "r");
        try { buffer = buffer.subarray(0, readSync(fd, buffer, 0, buffer.length, offset)); }
        finally { closeSync(fd); }
      }
      if (buffer.includes(0)) return "Binary file; text unavailable.";
    } else return "Only files and directories can be read.";
    const next = offset + buffer.length;
    return buffer.toString("utf8") + (next < size ? `\n[Next byte offset: ${next}]` : "");
  } catch {
    return "Workspace path cannot be read.";
  }
}

export async function runOpenAI({ apiKey, prompt, instructions, cwd, model, maxBudgetUsd, jsonSchema, timeoutMs }) {
  const start = Date.now();
  const rate = OPENAI_RATES.get(model);
  let inputTokens = 0, outputTokens = 0, costUsd = null, numTurns = 0, actualModel = model;
  const result = (structured, subtype) => ({
    structured, subtype, model: actualModel, costUsd, inputTokens, outputTokens, numTurns,
    durationMs: Date.now() - start,
  });
  if (!rate) return result(null, "model OpenAI bez skonfigurowanej stawki - sprawdź REVIEW_MODEL_2");

  const root = realpathSync(cwd);
  const input = [{ role: "user", content: prompt }];
  const signal = AbortSignal.timeout(timeoutMs);
  const request = {
    model, instructions, input, store: false, include: ["reasoning.encrypted_content"],
    reasoning: { effort: "low" }, tools: [PATH_TOOL], parallel_tool_calls: false,
    text: { format: { type: "json_schema", name: "review_verdict", strict: true, schema: jsonSchema } },
  };
  try {
    for (let turn = 0; turn < 12; turn++) {
      // Conservatively bound input by serialized UTF-8 bytes plus protocol overhead.
      // Stay under 272K input tokens (the long-context price tier for GPT-5.4).
      const inputBound = Buffer.byteLength(JSON.stringify(request)) + 2048;
      const outputLimit = Math.min(6000, Math.floor(((maxBudgetUsd - (costUsd ?? 0)) * 1_000_000 - inputBound * rate.input) / rate.output));
      if (inputBound > 272_000 || outputLimit < 512) return result(null, "limit kontekstu lub budżetu");
      const response = await fetch(ENDPOINT, {
        method: "POST", redirect: "error", signal,
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ ...request, max_output_tokens: outputLimit }),
      });
      numTurns++;
      if (!response.ok) return result(null, `OpenAI HTTP ${response.status}`);
      const data = await response.json();
      actualModel = data.model ?? model;
      if (data.usage) {
        const { input_tokens: inTokens, output_tokens: outTokens } = data.usage;
        const cached = data.usage.input_tokens_details?.cached_tokens ?? 0;
        inputTokens += inTokens;
        outputTokens += outTokens;
        costUsd = (costUsd ?? 0) + ((inTokens - cached) * rate.input + cached * rate.cached + outTokens * rate.output) / 1_000_000;
      }
      if (data.status !== "completed") return result(null, "OpenAI nie ukończył odpowiedzi");
      const calls = data.output.filter((item) => item.type === "function_call");
      if (!calls.length) {
        const text = data.output.flatMap((item) => item.content ?? [])
          .filter((part) => part.type === "output_text").map((part) => part.text).join("");
        return text ? result(JSON.parse(text), "success") : result(null, "OpenAI nie zwrócił werdyktu");
      }
      input.push(...data.output);
      for (const call of calls) {
        const output = call.name === PATH_TOOL.name ? readReviewPath(root, JSON.parse(call.arguments)) : "Unknown tool.";
        input.push({ type: "function_call_output", call_id: call.call_id, output });
      }
    }
    return result(null, "limit tur odczytu");
  } catch {
    return result(null, signal.aborted ? "limit czasu" : "błąd połączenia lub odpowiedzi OpenAI");
  }
}
