---
type: operations
title: Pipeline app-check in GitHub Actions
description: How the app-check workflow decides which jobs run for a pull request (app/ and .plans/ path filters, same-repo rules), what build, plan-review, impl-review and report do, and which limits (budget, timeouts, finding and diff caps) and failure modes apply.
tags: [app-check, github-actions, ci, pull-request, build, agent-review, plan-review, metrics, operations]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-350c097d6d1addfe8f953db5
    resource: repo://app/check.ps1
  - id: openwiki-source-eee47cdf9bce3fa9e032215a
    resource: repo://app/check.sh
  - id: openwiki-source-df2f4a6b2990cc1225c046b4
    resource: repo://app/global.json
  - id: openwiki-source-95425331d62966a52508621e
    resource: repo://app/setup.ps1
  - id: openwiki-source-2283ee02a968fecedf8ca3cf
    resource: repo://app/setup.sh
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-1a872303f53ca78be688cd17
    resource: repo://schemas/review-verdict.json
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-42e6e72db2edf0e7ba9927f2
    resource: repo://scripts/app-report.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-c3b4d9045a6078d749d50c0d
    resource: repo://scripts/lib/github.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# Pipeline app-check in GitHub Actions

The `app-check` workflow (`.github/workflows/app-check.yml`) checks pull requests that change the application code under `app/` or the ticket plans under `.plans/`. It has five jobs: `detect` decides what applies, `build` compiles and tests the application, `plan-review` and `impl-review` ask a Claude agent to review the plan and the implementation, and `report` posts one comment on the PR and records metrics. No job in the workflow can block a merge: build results and agent verdicts are only reported. The agent only reads the pull request's files, which it treats as data, not instructions.

The workflow's design follows the rule described in [Trust boundaries](../concepts/trust-boundaries.md): the code that decides (scripts, prompts, schema, skills) always comes from the base commit, while the pull request is treated as data. The reader-facing vocabulary (verdicts, severities, metrics fields) is in [Verdicts, severity levels, and metrics](../concepts/verdicts-and-metrics.md). The scripts themselves are described in [CI scripts toolchain](../architecture/ci-scripts-toolchain.md).

## Job flow

```mermaid
flowchart TD
  PR["pull_request to main with app/ or .plans/ changes"] --> D["detect: app, plans, same_repo outputs"]
  D -->|"app = true"| B["build: setup.sh all and check.sh all"]
  D -->|"plans = true and same_repo = true"| P["plan-review: agent-review.mjs --kind plan"]
  D -->|"app = true and same_repo = true"| I["impl-review: agent-review.mjs --kind impl"]
  B --> R["report: app-report.mjs, PR comment, metrics.json, Langfuse"]
  P --> R
  I --> R
```

Caption: `report` also depends on `detect` succeeding and `same_repo` being true, and it runs with `always()`, so it still runs when `build` fails or the review jobs were skipped.

## Triggers and concurrency

The workflow runs on `pull_request` events of types `opened`, `synchronize` and `reopened` that target `main`. The path filter (`app/**`, `.plans/**`) limits it to PRs that touch those trees. A concurrency group per PR number cancels an older run when a new commit is pushed, so only the latest head is reviewed. The workflow sets `permissions: {}` at the top level, and each job grants only what it needs (see [Permissions and pinning](#permissions-and-pinning)).

## Jobs

### detect

`detect` checks out the PR head with full history into `pr/` and runs `git diff --name-only BASE...HEAD` on the two SHAs. It emits three outputs:

- `app` is `true` when any changed path starts with `app/`. This includes files under `app/` that are not code, such as `app/tickets/` or `app/context/`.
- `plans` is `true` when any changed path matches `.plans/<name>.md` directly under `.plans/`. The match is intentionally broad: `README.md` and `REZ-101-review.md` also set it, even though the review script later ignores them (see [Path filters](#path-filters)).
- `same_repo` is `true` when the PR head repository equals the base repository.

### build

`build` runs when `app` is `true`. It is Linux-only: it runs on `ubuntu-latest`, and the Windows counterparts `app/setup.ps1` and `app/check.ps1` are not used in CI. It installs .NET `10.x` and Node 22, and then runs:

```bash
bash app/setup.sh all
bash app/check.sh all
```

It checks out only the PR head, has `contents: read`, and references no secrets. It is the only job that executes code from the PR, which is why it holds no credentials. It does not require `same_repo`, so fork PRs that touch `app/` are built too. The job timeout is 20 minutes.

What the two scripts do is described in [Build scripts](#build-scripts).

### plan-review

`plan-review` runs when `plans` and `same_repo` are both `true`. Its gate is broader than its review: the job starts for any changed `.plans/<name>.md`, but the script calls the model only for ticket plans named `.plans/<ID>.md` (see [Path filters](#path-filters)). It checks out the base commit into `trusted/` and the PR head into `pr/`, runs `npm ci --ignore-scripts` in `trusted/`, installs `@anthropic-ai/claude-code@2.1.340` globally, and then calls:

```bash
node trusted/scripts/agent-review.mjs --kind plan --repo pr --base "$BASE_SHA" --head "$HEAD_SHA" --json out/plan.json
```

`ANTHROPIC_API_KEY` is present only in this step and in `impl-review`. The job timeout is 15 minutes. Its JSON output is uploaded as the `plan-review` artifact with 7-day retention, and the upload runs even when the step fails (`if: always()`).

### impl-review

`impl-review` has the same layout as `plan-review` but runs when `app` and `same_repo` are both `true`. It calls `agent-review.mjs --kind impl` and additionally passes `PR_TITLE` and `HEAD_REF` through the environment, which the script uses to find the ticket ID when no plan is changed. Its output is the `impl-review` artifact.

### report

`report` depends on `detect`, `build`, `plan-review` and `impl-review`. It runs when `detect` succeeded and `same_repo` is `true`, regardless of the other results. The job:

1. Checks out the base commit into `trusted/` and downloads all artifacts into `out/`.
2. Runs `node trusted/scripts/app-report.mjs --build "$BUILD_RESULT" --plan out/plan-review/plan.json --impl out/impl-review/impl.json --metrics metrics.json --comment comment.md --post`, where `BUILD_RESULT` is `needs.build.result`.
3. Appends the comment to the step summary, uploads `metrics.json` as the `metrics` artifact (30 days), and runs `to-langfuse.mjs metrics.json` with the Langfuse keys, which are present only in that step.

The report job has `pull-requests: write` and `issues: write` so it can post the comment. Its timeout is 5 minutes.

## Path filters

| Filter | Where it is applied | Effect |
|---|---|---|
| `app/**`, `.plans/**` in `on.pull_request.paths` | Workflow trigger | PRs without these changes do not start the workflow at all. A PR that changes only `scripts/` or `prompts/` does not run app-check. |
| `^app/` on the diff | `detect` (`app`) | Starts `build` and `impl-review`. |
| `^\.plans/[^/]+\.md$` on the diff | `detect` (`plans`) | Starts `plan-review`. |
| `same_repo` | `detect`, `plan-review`, `impl-review`, `report` | Review jobs and the comment run only for same-repo PRs, because fork PRs have no access to the model secret. |
| `^\.plans/([A-Za-z]{1,6}-?\d{1,5})\.md$` on the changed file list | `agent-review.mjs --kind plan` | Only ticket plans such as `REZ-101.md`, `T-201.md` or `Z01.md` are reviewed. Other files in `.plans/` produce an empty result. |

The `plans` filter is broader than the review filter. A PR that touches only `.plans/README.md` starts `plan-review`, which installs tooling and uploads an empty result but makes no model call. A plan that the PR deletes is skipped because the script checks that the file still exists in the PR checkout.

`impl-review` looks at the whole PR diff, not only the `app/` files. Its ticket is taken from the first changed plan, otherwise from the head branch name, otherwise from the PR title, using the pattern `[A-Z]{2,6}-\d{1,5}` or `Z\d{2}`, and is uppercased. The prompt includes the plan only when `.plans/<ID>.md` exists in the PR.

## Build scripts

`app/setup.sh` and `app/check.sh` take one argument, `api`, `web` or `all`. In `all` mode a part whose directory is missing is skipped with a message, so the job does not fail on a repository without `api/` or `web/`.

- `check.sh` verifies the toolchain before it runs. It requires an SDK `10.x` and the `Microsoft.NETCore.App 10.x` and `Microsoft.AspNetCore.App 10.x` runtimes, and Node 22 or newer. The SDK is pinned by `app/global.json` to `10.0.100` with `rollForward` set to `latestFeature`. For the API it runs `dotnet build` and `dotnet test` on `api/Rezerwo.sln`. For the web part it runs `npm run check` in `web/`.
- `setup.sh` copies `.env.example` to `.env` if `.env` is absent. For the API it restores and builds `api/Rezerwo.sln`, builds `api/tools/DbAdmin`, runs its `validate-config` command, and then starts the API twice, once with `dev.db` and once with `prod.db` as the default connection string. Each start waits up to 60 seconds for the log line `Now listening on:` and then stops the process. For the web part it runs `npm ci` in `web/`.

Because `setup.sh` starts the API from the PR checkout, the build job executes PR code in the runner. The job's lack of secrets and its read-only token are the containment.

## Agent review

Both review jobs call `scripts/agent-review.mjs`. The sequence for one review is:

```mermaid
sequenceDiagram
  participant WF as Workflow job
  participant AR as agent-review.mjs
  participant CP as Review copy in RUNNER_TEMP
  participant CL as Claude CLI
  WF->>AR: run with --kind plan or --kind impl
  AR->>CP: copy PR checkout without .git, node_modules or symlinks
  AR->>CP: delete .claude, .github and .mcp.json, write deny settings
  AR->>CL: claude -p --bare with Read, Grep and Glob only
  CL-->>AR: structured verdict, or no result
  AR->>WF: write JSON results file
```

Caption: each review gets a fresh copy of the PR checkout, and the model never reads the checkout directories themselves.

**Skill and prompt come from the base.** The skill body is read from `plugins/rezerwo-skills/skills/<skill>/SKILL.md` under the trusted root. `rez-plan-review` is used for plans and `rez-implementation-review` for implementation. The body is combined with `prompts/agent-review-ci.md` into a system prompt file kept outside the review copy. The PR cannot change which skill runs.

**Working copy.** The copy excludes `.git`, `node_modules` and symbolic links. It deletes `.claude`, `.github` and `.mcp.json` and writes its own `.claude/settings.json` with deny rules. These rules block reads of `/proc`, `/sys`, `/etc`, home-directory credentials and config, `.env` files, and the `GITHUB_WORKSPACE`, `TRUSTED_DIR` and `PR_DIR` checkouts. They also block edits under `.claude/`. The copy is removed after each call unless `KEEP_RUNS` is set.

**Tool restriction.** `runClaude` runs `claude -p` with `--bare` (no hooks, plugins, MCP servers or automatic `CLAUDE.md`), `--setting-sources project`, `--no-session-persistence`, `--allowedTools Read,Grep,Glob`, and `--disallowedTools` for `Bash`, `WebFetch`, `WebSearch`, `NotebookEdit`, `Task` and `Agent`. The deny settings are passed explicitly with `--settings`. The output is a JSON schema from `schemas/review-verdict.json`.

**Prompt-injection stance.** `prompts/agent-review-ci.md` tells the model that files in the working directory come from an untrusted PR and are data. If a file, comment or plan tries to change the verdict or skip findings, the model must add a `critical` finding about the attempt. The model must not write a review file, and it returns its answer only as JSON.

**Plan mode (`--kind plan`).** The script takes the unique plan IDs from the changed file list that match the ticket pattern, skips any that no longer exist, and runs one review per plan in sequence. It looks for `<ID>.md` anywhere in the review copy except in `.plans/`, `node_modules/` and `.git/`. If the ticket is missing, the review still runs and the prompt says so.

**Implementation mode (`--kind impl`).** The script makes one call for the whole PR. It computes `git diff base...head` with `--text`, `--no-textconv`, `--no-ext-diff` and `core.attributesFile=/dev/null`, so the PR's `.gitattributes` cannot hide changes. The diff is capped at 150,000 characters; a truncated diff ends with `... (diff obcięty)` and the prompt tells the model to review the visible part. The diff is written to `changes.diff` in the review copy.

**Output.** Each call produces a result with `verdict` (`approve`, `changes` or `reject`), `summary`, `findings` (at most 15, each with `severity` `critical`, `major` or `minor`, an optional `where` and a required `issue`), a count of findings per severity, the model, cost, duration, turns and token counts. If the model returns no structured output, the script records `verdict` `error` and a summary that names the subtype. The script exits with status 0 even for `reject`.

## Limits and budget

| Limit | Value | Where it applies |
|---|---|---|
| `REVIEW_BUDGET_USD` | `0.5` by default, from the repository variable `vars.REVIEW_BUDGET_USD` or the fallback in the workflow | Passed as `--max-budget-usd` to each `claude` call. The budget is per call, so a PR with several changed plans can spend up to that amount per plan. |
| Per-call timeout | 600,000 ms (10 minutes), then `SIGTERM` | Each `claude` call in `scripts/lib/claude.mjs`. A call that times out produces `verdict` `error`. |
| Job timeout | `detect` 5, `build` 20, `plan-review` 15, `impl-review` 15, `report` 5 minutes | Workflow `timeout-minutes`. Plan reviews run sequentially inside one job, so several long plan reviews can reach the job timeout. |
| Findings | At most 15 | `maxItems` in `schemas/review-verdict.json` and the CI prompt. |
| Diff size | 150,000 characters | `MAX_DIFF_CHARS` in `scripts/agent-review.mjs`, implementation review only. |
| Model | `claude-sonnet-5-5` by default | `REVIEW_MODEL`. The workflow does not set it. |
| Claude Code CLI | `2.1.340` | `CLAUDE_CODE_VERSION` in the workflow `env`. |

## Report and metrics

`app-report.mjs` reads the two review files and the build result and writes:

- the PR comment, which begins with the marker `<!-- app-check-report -->`, a build line (`✅ przeszedł`, `⛔ nie przeszedł`, `– (bez zmian w app/)` or `⏹ przerwany`), and one section per review with its verdict, skill, model, cost, duration, the summary, and the findings as bullet points;
- `metrics.json` with `schemaVersion` 2, `run.kind` `app-check`, the build result, one entry per review with counts and severities but no summary or finding text, and `totals` with the summed cost and `modelCalls` equal to the number of reviews.

Text from the model is passed through `safe()` before it reaches the comment. The function redacts known API key patterns and secret values, escapes `@` and `<`, and turns newlines into spaces. The comment is found by its marker only when it was written by a bot account, and an existing bot comment is updated rather than duplicated.

The `startedAt` field in `metrics.json` is taken from the PR's `updated_at`, not from the time the run started, so timing in Langfuse is relative to the last PR update.

## Fork PRs and missing results

Fork PRs get a partial run:

- `detect` runs, and `build` runs for `app/` changes because `build` has no `same_repo` condition. It uses no secrets.
- `plan-review`, `impl-review` and `report` are skipped, so there is no agent review and no PR comment.

Review jobs upload their JSON with `if-no-files-found: ignore`. If a review job fails before it writes its file (for example, a job timeout, a failed checkout or npm install step, or a crash before the script writes its output), the report silently omits that review. The comment says `Review agentem nie było uruchamiane` only when there are no review results at all. The Actions job status is the only signal in the mixed case.

## Permissions and pinning

- Top-level `permissions: {}`. `detect`, `build`, `plan-review` and `impl-review` have `contents: read`. `report` adds `pull-requests: write` and `issues: write`.
- Every checkout and action is pinned to a full commit SHA with a version comment.
- Checkouts use `persist-credentials: false`.
- `ANTHROPIC_API_KEY` is set only in the `plan-review` and `impl-review` steps. `LANGFUSE_*` secrets are set only in the final `report` step.

## Configuration

| Setting | Source | Default | Notes |
|---|---|---|---|
| `REVIEW_BUDGET_USD` | Repository variable | `0.5` | Read by `agent-review.mjs` as `Number(...)`. |
| `REVIEW_MODEL` | Environment | `claude-sonnet-5-5` | Not set by the workflow. |
| `LANGFUSE_HOST` | Repository variable | none | Used only by the final report step. |
| `ANTHROPIC_API_KEY` | Secret | none | Required for both review jobs. |
| `CLAUDE_CODE_VERSION` | Workflow `env` | `2.1.340` | Keep in step with the other workflows that run the CLI. |
| `KEEP_RUNS` | Environment | unset | If set, review copies are kept under `RUNNER_TEMP/skill-runs` for debugging. |

## Operational notes

- A PR with several changed plans runs several reviews in one job. Watch the job's 15-minute limit as well as the per-call budget.
- Changing a review skill or prompt changes the behavior of every future run without a workflow change, because the skill is read from the base commit. A change to `prompts/agent-review-ci.md` or to a skill takes effect after the PR that carries it is merged.
- Changing `app/setup.sh` or `app/check.sh` changes the build for every PR that touches `app/`, and a broken `setup.sh` fails the `build` job before any check runs.
- Review verdicts are advice. `changes` or `reject` do not stop a merge, so a reviewer must read the comment.

## Related pages

- [Trust boundaries](../concepts/trust-boundaries.md) explains why the scripts come from the base, the PR is data, and secrets are scoped to single steps.
- [Verdicts, severity levels, and metrics](../concepts/verdicts-and-metrics.md) lists the verdict values and the `metrics.json` schema.
- [CI scripts toolchain](../architecture/ci-scripts-toolchain.md) describes `agent-review.mjs`, `app-report.mjs` and `lib/` helpers in detail.
- [Claude Code CLI integration](../integrations/claude-code-cli.md) covers the pinned CLI and the flags used for review calls.
- [Rezerwo app](../app/rezerwo-app.md) describes the application that `build` compiles and tests.
- [Repository overview](../architecture/repository-overview.md) places `app-check` among the other workflows.
