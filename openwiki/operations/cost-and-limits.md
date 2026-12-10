---
type: operations-reference
title: Koszty i limity (cost and limits in CI)
description: Reference for every USD budget, timeout, model default, concurrency setting and size threshold that bounds cost and run time in the skill-check, app-check and OpenWiki CI workflows, with the default value, where it is set, and what happens when it is exceeded.
tags: [ci, cost, budget, limits, timeouts, claude-code, eval, openwiki, github-actions]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-6d3ac2bdfb0e76882a670989
    resource: repo://.github/workflows/openwiki.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-1a872303f53ca78be688cd17
    resource: repo://schemas/review-verdict.json
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-5d66e8fa3bd62d04bbf8c798
    resource: repo://scripts/openwiki/node_modules/openwiki/dist/config/constants.js
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# Cost and limits in CI

This page lists the numbers that control what a CI run may spend and how long it may take. It covers the automated pipelines that call a model: [skill-check](skill-check-pipeline.md), [app-check](app-check-pipeline.md) and [OpenWiki generation](openwiki-generation.md). Most values have a hard-coded fallback in a script, and a few can be overridden with repository variables in the workflow. Read the tables as "default, where it is set, and what the code does when the limit is hit".

Operating rule: do not run security checks, evals or agent reviews unless they are needed. Every one of them calls a paid model, and the `run-eval` label deliberately makes evals opt-in.

## Models and tool versions

| Setting | Default | Where it is set | Used by |
| --- | --- | --- | --- |
| `EVAL_MODEL` | `claude-sonnet-5-5` | fallback in `scripts/run-eval.mjs`; not set in workflows | candidate and reference runs of each eval case |
| `EVAL_JUDGE_MODEL` | `claude-haiku-5-5` | fallback in `scripts/run-eval.mjs`; not set in workflows | blind A/B judge call |
| `SECURITY_MODEL` | `claude-sonnet-5-5` | fallback in `scripts/security-review.mjs`; not set in workflows | skill safety review |
| `REVIEW_MODEL` | `claude-sonnet-5-5` | fallback in `scripts/agent-review.mjs`; not set in workflows | plan and implementation review |
| `OPENWIKI_MODEL_ID` | `claude-haiku-5-5` | `vars.OPENWIKI_MODEL_ID` with fallback in `.github/workflows/openwiki.yml` | OpenWiki page generation |
| `CLAUDE_CODE_VERSION` | `2.1.340` | `env` block of `skill-check.yml` and `app-check.yml` | global `@anthropic-ai/claude-code` install |

The Claude Code CLI is pinned to 2.1.340 only in the two PR-check workflows. The OpenWiki workflow installs its own packages from the `scripts/openwiki` lockfile and does not install Claude Code.

The repository currently has a single OpenWiki workflow, `.github/workflows/openwiki.yml`. Any cost or limit described for an `openwiki-update` workflow in other pages does not apply to the current tree, so the OpenWiki values on this page come from `openwiki.yml` alone.

## USD budgets

Budgets reach the Claude CLI as `--max-budget-usd`, which `scripts/lib/claude.mjs` adds only when the value is truthy. The scripts do not re-implement the CLI's cap. They sum the reported `total_cost_usd` values and, for eval, stop starting new cases once the sum reaches the limit.

| Limit | Default | Where set | Scope | Effect when reached |
| --- | --- | --- | --- | --- |
| `EVAL_BUDGET_USD` | `2` | `vars.EVAL_BUDGET_USD` (fallback `'2'`) in the skill-check eval step; fallback `2` in `run-eval.mjs` | The whole `run-eval.mjs` process, which evaluates one skill. The counter starts at zero for each process. | Checked before each case. Remaining cases are recorded as `skipped_budget`, the summary sets `budgetExceeded`, and the job keeps going. |
| `EVAL_CASE_BUDGET_USD` | `0.5` | fallback in `run-eval.mjs`; not set in workflows | A single case: each candidate or reference agent run | Passed as `--max-budget-usd`. The run stops at the CLI cap, and its cost counts toward the `EVAL_BUDGET_USD` total. |
| Judge cap | `0.2` | constant in `run-eval.mjs`; not configurable | Each judge call | Passed as `--max-budget-usd`. A judge call that returns no structured verdict makes the case `error`. |
| `SECURITY_BUDGET_USD` | `0.3` | fallback in `security-review.mjs`; the skill-check security step does not pass it | Each skill reviewed | A missing verdict becomes `error`, which blocks the gate. |
| `REVIEW_BUDGET_USD` | `0.5` | `vars.REVIEW_BUDGET_USD` (fallback `'0.5'`) in both review steps of `app-check.yml`; fallback in `agent-review.mjs` | Each `agent-review.mjs` call | A missing verdict becomes `error`. The app-check workflow has no gate job, so the error is reported only in the PR comment. |

Three details matter when you change these numbers:

- **The eval total is per skill, not per PR.** The eval step runs `run-eval.mjs` once for each changed skill, and each process starts its own counter at zero. With `N` changed skills the worst-case total is about `N × EVAL_BUDGET_USD`.
- **The eval total can be overshot.** `EVAL_BUDGET_USD` is checked only before a case starts. A case that has started is never cut short. A case has two agent runs plus one judge call, so with default values one case can add roughly `2 × 0.5 + 0.2 = 1.2` USD after the check passes.
- **Plan review multiplies the review budget.** `agent-review.mjs --kind plan` makes one call per changed `.plans/<ID>.md` file, all in one job. Each call gets its own `REVIEW_BUDGET_USD`.

`EVAL_CASE_BUDGET_USD`, `SECURITY_BUDGET_USD`, `EVAL_MODEL`, `REVIEW_MODEL`, `SECURITY_MODEL` and `EVAL_JUDGE_MODEL` can be set in the environment of a local run, but no workflow forwards them. In CI they always take their script defaults.

No USD budget is set for OpenWiki. The workflow sets no budget variable, so its cost is bounded only by the model choice, the page concurrency and the job timeout.

## Call timeouts

`runClaude` in `scripts/lib/claude.mjs` takes a `timeoutMs` argument, defaulting to 300 000 ms (300 s). When the timer fires, it sends `SIGTERM` to the CLI process and does not escalate to `SIGKILL`. The process then closes without a `result` event. `ok` is false, `isError` is true and `subtype` is `no_result`, so every caller records the call as failed.

| Call | Timeout | Set in | Effect when reached |
| --- | --- | --- | --- |
| Eval candidate and reference runs | 300 s (default) | not passed by `run-eval.mjs` | Case status `error`. The judge is not called. |
| Eval judge | 120 s | `run-eval.mjs` | Case status `error`. |
| Security review | 180 s | `security-review.mjs` | Verdict `error`. The security step exits 1 and the gate fails. |
| Agent review | 600 s | `agent-review.mjs` | Verdict `error`. The report shows it. |

## Job timeouts

GitHub's `timeout-minutes` ends a job that runs too long. Steps marked `if: always()` still run afterwards, so partial artifacts can reach the report job.

| Workflow | Job | Timeout (min) | Notes |
| --- | --- | --- | --- |
| `skill-check.yml` | `detect` | 5 | Checkout and changed-skill listing |
| | `lint` | 5 | Deterministic, no model |
| | `security` | 10 | One model call per changed skill, each capped at 180 s |
| | `eval` | 30 | Runs only with the `run-eval` label from a same-repo PR |
| | `report` | 5 | Builds comment, sends metrics, removes the label |
| | `gate` | 2 | Decides the required `gate` check |
| `app-check.yml` | `detect` | 5 | Path filters for `app/` and `.plans/` |
| | `build` | 20 | Linux only; runs `app/setup.sh all` and `app/check.sh all` |
| | `plan-review` | 15 | Same-repo PRs that change a plan file |
| | `impl-review` | 15 | Same-repo PRs that change `app/` |
| | `report` | 5 | Comment and metrics |
| `openwiki.yml` | `build` | 60 | Full generation, commit to `main`, visualizer export |
| | `deploy` | 5 | GitHub Pages deployment |

Other concurrency controls also limit cost:

- `skill-check` and `app-check` use one concurrency group per PR with `cancel-in-progress: true`, so a new push cancels the previous run.
- `openwiki.yml` uses the single group `openwiki` with `cancel-in-progress: false`. Runs queue, because a cancelled generation would lose all its work.
- `skill-check` listens to the `labeled` event. Adding any label re-runs the whole pipeline, including the paid security step.
- Evals run only when the PR carries the `run-eval` label. The report job removes that label after the run, so each eval must be requested again.

## OpenWiki page concurrency

`openwiki.yml` sets `OPENWIKI_PAGE_CONCURRENCY` to `"8"`, which is the largest value the bundled OpenWiki library accepts. The library reads the variable in `resolvePageConcurrency`: unset means 1, and any value that is not an integer from 1 to 8 makes the run fail with an "Invalid OPENWIKI_PAGE_CONCURRENCY" error. The setting controls how many model calls run at once, so it is the main cost and rate-limit lever for a generation run. The library can also lower concurrency on its own after a provider rate limit.

## Size and count thresholds

| Limit | Value | Where set | Enforced by | Effect when exceeded |
| --- | --- | --- | --- | --- |
| `SKILL.md` line count | 500 lines | `MAX_LINES` in `scripts/lint-skill.mjs` | lint | `block` verdict. The lint result blocks the gate. |
| `description` length | 1024 characters | `MAX_DESCRIPTION` in `lint-skill.mjs` | lint | `block`. |
| `description` minimum | 40 characters | constant in `lint-skill.mjs` | lint | `warn` only. |
| Eval cases per skill | 2 to 3 | `lint-skill.mjs` | lint | `block` for fewer or more. |
| Skill file size | 200 000 bytes | constant in `lint-skill.mjs` | lint | `warn` only. The oversized file is skipped by the risky-pattern scan and URL-host check, so a warning does not mean the file was inspected. |
| Review diff | 150 000 characters | `MAX_DIFF_CHARS` in `agent-review.mjs` | implementation review only | Diff is cut and `... (diff obcięty)` is appended. The prompt tells the reviewer to review the visible part. The plan review has no cut. |
| Review findings | 15 | `maxItems` in `schemas/review-verdict.json`, plus the instruction in `prompts/agent-review-ci.md` | the schema and the prompt | The limit is not enforced in code. `agent-review.mjs` does not slice `findings`, so the cap relies on the structured-output schema. |
| OpenWiki page concurrency | 8 (max) | `OPENWIKI_PAGE_CONCURRENCY: "8"` in `openwiki.yml` | OpenWiki library, which accepts integers 1 to 8 | Concurrent model calls per run. An out-of-range value makes OpenWiki fail. |

The findings limit is a good example of a rule that exists in three places. The schema constrains the output, the prompt asks for it, and the script stores whatever the model returns. Changing the limit therefore means editing both the schema and the prompt.

## How the pieces connect

```mermaid
flowchart TD
  A[PR opened or labeled] --> B[detect: changed skills]
  B --> C[lint: deterministic, no budget]
  C --> D[security: 0.3 USD and 180 s per skill]
  D --> G[gate: fails on block or error]
  B --> E{run-eval label and same repo}
  E -- yes --> F[eval: 2 USD total per skill, 0.5 USD per run, 0.2 USD judge]
  F --> R[report removes run-eval label]
  G --> R
```

## Failure semantics

- **A missing verdict is an error, not a pass.** `security-review.mjs` uses `verdict ?? "error"` and exits with 1 for `block` or `error`. The skill-check gate then fails, so a budget or timeout hit on the security step blocks the PR instead of letting it through.
- **Eval failures do not block.** The eval step ends with `|| echo "::warning::..."`, and the gate job does not depend on eval. A budget-skipped or errored case lowers the reported score but never fails the PR.
- **Lint is free but can block.** The lint job calls no model, so it costs nothing. Its size and contract thresholds (500 lines, 1024 characters, 2 to 3 cases) do block the gate.
- **A failed OpenWiki generation publishes nothing.** `openwiki.yml` sets no `continue-on-error`, and its commit and visualizer-export steps have no `if:` override, so they run only after a successful generation. A run that hits the 60-minute timeout or fails mid-generation therefore leaves `main` and the Pages artifact unchanged.

## Where to change a limit

- For a value that operators should tune per repository, set a repository variable. Today that is `EVAL_BUDGET_USD`, `REVIEW_BUDGET_USD`, `OPENWIKI_MODEL_ID` and `LANGFUSE_HOST`.
- For everything else, change the constant in the script or the `timeout-minutes` field in the workflow. Update this page and the pipeline pages when you do.
- `SECURITY_BUDGET_USD`, `EVAL_CASE_BUDGET_USD` and the model variables are read from the environment by the scripts, but the workflows do not pass them. Wiring them up is a workflow change and needs a review of its effect on the security gate.

For the agent invocation model behind these budgets, see [Eval harness](../architecture/eval-harness.md). For how traces and metrics that record these costs reach Langfuse, see [Langfuse tracing](../integrations/langfuse-tracing.md).
