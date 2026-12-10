---
type: integration
title: Claude Code CLI integration in CI scripts
description: How the CI scripts run `claude -p` through runClaude, including flags, stream-json parsing, captured skill and denied-tool data, tool restrictions, the CLAUDE_BIN override, and the Claude Code version pinned in the workflows.
tags: [claude-code, cli, stream-json, ci, sandbox, skills, github-actions]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-09160a15c85836458c6d2077
    resource: repo://.claude-plugin/marketplace.json
  - id: openwiki-source-1fe463fcf07912e5cdbb5a91
    resource: repo://.claude/settings.json
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-ff0fc3c16fd4fc3132052fcb
    resource: repo://plugins/rezerwo-skills/.claude-plugin/plugin.json
  - id: openwiki-source-0c46795906c98e75e014e395
    resource: repo://schemas/security-verdict.json
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# Claude Code CLI integration in CI scripts

The CI scripts under `scripts/` call the Claude Code CLI non-interactively. Every call goes through one function, `runClaude` in [`scripts/lib/claude.mjs`](../../scripts/lib/claude.mjs). It spawns `claude -p`, reads the `stream-json` output line by line, and returns one normalized object. Three scripts use it:

- [`agent-review.mjs`](../../scripts/agent-review.mjs) runs the plan and implementation reviews from the `app-check` workflow.
- [`security-review.mjs`](../../scripts/security-review.mjs) runs the model-based safety check on changed skills.
- [`run-eval.mjs`](../../scripts/run-eval.mjs) runs the candidate and reference variants of each eval case, plus the judge call.

The surrounding CI pipeline is described in [CI Scripts Toolchain](../architecture/ci-scripts-toolchain.md). The trust model behind the sandbox rules is in [Trust Boundaries](../concepts/trust-boundaries.md).

## Binary selection and version pin

`runClaude` picks the executable with `process.env.CLAUDE_BIN || "claude"`. `CLAUDE_BIN` therefore overrides the binary path. It is read on every call and is not a credential. The lint step does not touch it: `lint-skill.mjs` never calls `claude`, and the lint job in `skill-check.yml` installs no CLI and receives no `ANTHROPIC_API_KEY`.

The version is pinned with `CLAUDE_CODE_VERSION: "2.1.340"` in the `env` block of both `skill-check.yml` and `app-check.yml`. The CLI is installed globally with `npm i -g` using that variable, and only in steps that run the model:

| Workflow | Job or step | Uses the model |
|---|---|---|
| `skill-check.yml` | `security` | yes, `security-review.mjs` |
| `skill-check.yml` | `eval` | yes, `run-eval.mjs` |
| `app-check.yml` | `plan-review` | yes, `agent-review.mjs --kind plan` |
| `app-check.yml` | `impl-review` | yes, `agent-review.mjs --kind impl` |

The `detect`, `lint`, `report`, and `gate` jobs do not install the CLI. `ANTHROPIC_API_KEY` is set only in the same steps that run the model.

## Plugin marketplace and project settings

The skills are shipped as one Claude Code plugin, distributed from the repository itself through a directory marketplace:

- `.claude-plugin/marketplace.json` declares the marketplace `rezerwo-skills` with one plugin entry, also named `rezerwo-skills`, whose `source` is `./plugins/rezerwo-skills`.
- `plugins/rezerwo-skills/.claude-plugin/plugin.json` is the plugin manifest. Its version matches the marketplace entry (`0.2.0`). The skills themselves live under `plugins/rezerwo-skills/skills/`.
- `.claude/settings.json` registers the repository root as a directory marketplace under `extraKnownMarketplaces` and sets `enabledPlugins` to `rezerwo-skills@rezerwo-skills`. Opening the repository in Claude Code therefore enables the plugin without a separate install step. No release pipeline for the plugin was found; publication is the commit itself.

The same settings file also holds developer-side permissions (an allow rule for `dotnet test`, deny rules for application secrets and a production database, and ask rules for `git push`) and `PreToolUse` hooks for Bash and PowerShell that run scripts under `app/.claude/hooks/`. These apply to interactive sessions in the repository.

CI does not use that file. The model-running scripts remove `.claude` from their working copies and write their own deny rules, so the marketplace and enabled-plugin entries are not in effect during CI runs. Eval skills reach the model by being copied into `.claude/skills/<name>` of the fixture workspace instead (see [Where the skill text goes](#where-the-skill-text-goes)).

## Call sites and options

Each caller passes its own tool allow list, budget, timeout, and optional schema:

| Caller | `allowedTools` | Budget (env, default) | Timeout | Other options |
|---|---|---|---|---|
| `agent-review.mjs` | `Read`, `Grep`, `Glob` | `REVIEW_BUDGET_USD`, 0.5 | 600 s | `bare: true`, `appendSystemPromptFile`, inline `settings`, `review-verdict.json` schema |
| `security-review.mjs` | `Read`, `Grep`, `Glob` | `SECURITY_BUDGET_USD`, 0.3 | 180 s | `security-verdict.json` schema |
| `run-eval.mjs` candidate and reference | `Skill`, `Read`, `Grep`, `Glob`, `Write(./**)`, `Edit(./**)` | `EVAL_CASE_BUDGET_USD`, 0.5 | default 300 s | none |
| `run-eval.mjs` judge | none (flag omitted) | fixed 0.2 | 120 s | `judge-verdict.json` schema, model `EVAL_JUDGE_MODEL`, default `claude-haiku-5-5` |

Models default to `claude-sonnet-5-5` through `REVIEW_MODEL`, `SECURITY_MODEL`, and `EVAL_MODEL`.

### Arguments

`runClaude` always builds these arguments:

- `-p <prompt>`, the prompt text.
- `--output-format stream-json` and `--verbose`, which produce one JSON event per line.
- `--setting-sources project`, so project-level settings are loaded. The sandbox writes `.claude/settings.json` into the working copy, and that file carries the deny rules.
- `--no-session-persistence`, so no session is stored after the run.
- `--disallowedTools Bash,WebFetch,WebSearch,NotebookEdit,Task,Agent`, a fixed deny list applied to every caller regardless of `allowedTools`.

It adds these conditionally:

- `--bare` only when `bare` is set. The code comment says this strips hooks, plugins, MCP servers, and the automatic `CLAUDE.md`. Only `agent-review.mjs` sets it, because the agent reads untrusted pull request code.
- `--settings <json>` when `settings` is given. `agent-review.mjs` passes the deny rules inline, so they do not depend on project settings being loaded.
- `--append-system-prompt-file <path>` when `appendSystemPromptFile` is given.
- `--allowedTools <list>` only when the list is non-empty. The judge call passes an empty list, so it runs with the fixed deny list and the prompt, without an allow list.
- `--model`, `--max-budget-usd`, and `--json-schema <json>` when the matching option is set. The schema is what fills `structured_output`.

## Where the skill text goes

Scripts deliver skill content in different ways. Only the review script puts `SKILL.md` into the system prompt:

- **`agent-review.mjs`**: `skillPromptFile` reads the `SKILL.md` body from the trusted base checkout (`plugins/rezerwo-skills/skills/<skill>/SKILL.md`), appends `prompts/agent-review-ci.md`, and writes the result to a file under `workRoot()/prompts`. That file is passed with `--append-system-prompt-file`. It sits outside the review working directory, so the reviewed pull request cannot read or edit it. The file is deleted when the script finishes. The skill always comes from the base branch, never from the pull request.
- **`security-review.mjs`**: copies the skill directory into the working copy and sends `prompts/security-review.md` through `-p`. The skill is the data under review, not a system prompt.
- **`run-eval.mjs`**: copies the skill into `.claude/skills/<name>` of the fixture workspace, excluding `evals/` so the model cannot read the rubric. The `Skill` tool then loads it.

### Review workspace

`agent-review.mjs` copies the pull request checkout into a fresh directory under `workRoot()`. It skips `.git`, `node_modules`, and symbolic links. It removes `.claude`, `.github`, and `.mcp.json`, then writes `.claude/settings.json`. `denyRules()` in `scripts/lib/sandbox.mjs` supplies the deny list. It blocks reads of `/proc`, `/sys`, `/etc`, SSH, AWS, and Claude config paths, `.npmrc`, `.gitconfig`, and `.env` files. It also blocks `Edit(.claude/**)`, and it blocks reads of the GitHub workspace, trusted, and PR checkout directories when those environment variables are set.

## Parsing the stream

`runClaude` consumes the child's stdout. The sequence below shows the path from a caller to the returned object.

```mermaid
sequenceDiagram
    participant Caller as Caller script
    participant Lib as runClaude
    participant CLI as claude process
    Caller->>Lib: prompt, cwd, tools, budget, schema
    Lib->>CLI: spawn CLAUDE_BIN with arguments, stdin ignored
    loop each stdout line
        CLI-->>Lib: stream-json event
        Lib->>Lib: collect skills, tools, denials, result
    end
    CLI-->>Lib: process closes
    Lib-->>Caller: ok, structured, subtype, costUsd, skillsInvoked
```

Caption: the caller spawns the CLI once and collects everything from the event stream before returning.

How the stream is handled:

- **Line splitting.** stdout chunks are appended to a buffer and split on `\n`. Each complete line is parsed as JSON. Blank lines and lines that fail to parse are skipped silently. Any remaining text is parsed when the process closes.
- **`assistant` events.** For each `tool_use` block in `message.content`, the block's `name` is appended to `toolsUsed`. When the name is `Skill`, the skill name is taken from `input.skill`, falling back to `input.command` and then `input.name`, and appended to `skillsInvoked`.
- **Permission denials.** Any event with a `permission_denials` array contributes each entry's `tool_name`, or `toolName`, or `"unknown"`, to `deniedTools`.
- **`result` event.** The last `result` event seen is kept as the final result.

On close, the function resolves with these fields:

- `ok` is true only when a result exists and `is_error` is false. It does not check the exit code.
- `structured` is `structured_output` from the result, or `null` when absent. Callers use this field for their verdicts.
- `result` is the text from the result event.
- `subtype` is the result's `subtype`, or `"no_result"` when no result event arrived.
- `costUsd` is `total_cost_usd`, or 0. `durationMs`, `numTurns`, `usage`, and `modelUsage` come from the result event.
- `isError` is true when there is no result, and otherwise mirrors `is_error`.
- `exitCode`, `skillsInvoked`, `toolsUsed`, `deniedTools`, and `stderrTail` (the last 500 characters of stderr) are returned as well.

`toolsUsed` and `deniedTools` are captured but no script in `scripts/` reads them. The scripts depend on `structured`, `subtype`, `costUsd`, `usage`, and `skillsInvoked`.

### Timeouts and failures

- A timer sends `SIGTERM` to the child after `timeoutMs`. The timer is cleared on close. A killed run usually produces no result, so the caller receives `subtype: "no_result"` and `isError: true`.
- The module attaches no `error` listener to the child process. A spawn failure, such as a missing binary, is therefore not turned into a result object. Operators should treat a missing CLI as a job-level failure.
- Callers map a missing `structured` value to an error. `agent-review.mjs` sets the verdict to `"error"` and includes the subtype in the summary. `security-review.mjs` sets the verdict to `"error"`, and its exit code is 1 for `block` or `error`. `run-eval.mjs` marks the case `error` when either variant has `isError`, or when the judge returns no structured output.
- `run-eval.mjs` marks a case `skill_not_invoked` when the candidate's `skillsInvoked` contains neither the skill name nor a `plugin:skill` name ending in `:<skill>`.

## Budgets and cost tracking

Each call receives `--max-budget-usd` from its caller's budget. `run-eval.mjs` also keeps a running total, `EVAL_BUDGET_USD`, which defaults to 2 in the script and is set from `vars.EVAL_BUDGET_USD` in the workflow. The total is checked before each case, not before each call. A case that has already started can therefore finish after the total is exceeded. Cost fields are reported per run and are summarized in [Cost and Limits](../operations/cost-and-limits.md).

## Configuration reference

| Variable | Read by | Purpose |
|---|---|---|
| `CLAUDE_BIN` | `runClaude` | Overrides the CLI executable. Defaults to `claude` on `PATH`. |
| `CLAUDE_CODE_VERSION` | workflows | Pins the npm version of `@anthropic-ai/claude-code`. Currently `2.1.340`. |
| `REVIEW_MODEL`, `REVIEW_BUDGET_USD` | `agent-review.mjs` | Model and per-call budget for plan and implementation reviews. |
| `SECURITY_MODEL`, `SECURITY_BUDGET_USD` | `security-review.mjs` | Model and per-call budget for skill safety checks. |
| `EVAL_MODEL`, `EVAL_JUDGE_MODEL`, `EVAL_CASE_BUDGET_USD`, `EVAL_BUDGET_USD` | `run-eval.mjs` | Models and budgets for evals. |
| `KEEP_RUNS` | `sandbox.mjs` | When set, working directories are kept instead of removed. |

## Invariants and extension points

- The skill and the review prompt come from the trusted base checkout. Pull request content is only ever used as data inside the working directory.
- The fixed `--disallowedTools` list applies to every call. Adding a tool to an `allowedTools` list does not override it.
- Structured output depends on passing `--json-schema`. A caller without a schema receives only the free-text `result`.
- To add a new caller, call `runClaude` with an explicit `allowedTools` list, a budget, a timeout, and a schema if the output must be machine-readable. Keep the workspace in a copy, not in the PR checkout itself.
- To change the CLI version, update `CLAUDE_CODE_VERSION` in both `skill-check.yml` and `app-check.yml` together, since both pin the same value.
