---
type: operations
title: Pipeline app-check in GitHub Actions
description: How the app-check workflow decides which jobs run for a pull request (app/ and .plans/ path filters, pull_request_target, job conditions), how the separate app-build workflow produces the build result that report polls, what plan-review and impl-review do, and which limits (budget, timeouts, finding and diff caps) and failure modes apply.
tags: [app-check, app-build, github-actions, ci, pull-request, agent-review, plan-review, metrics, operations]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T05:46:43.480Z
sources:
  - id: openwiki-source-cb46ab4a7a2273b5647010de
    resource: repo://.github/workflows/app-build.yml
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
generated: { by: "openwiki/0.9.0", at: "2026-12-10T05:46:43.480Z" }
---

# Pipeline app-check in GitHub Actions

The `app-check` workflow (`.github/workflows/app-check.yml`) reviews pull requests that change the application under `app/` or the ticket plans under `.plans/`. It has four jobs: `detect` decides what applies, `plan-review` and `impl-review` ask a Claude agent to review the plan and the implementation, and `report` waits for the build result, posts one comment on the PR and records metrics. The build itself is not a job of `app-check`. It runs in the separate `app-build` workflow (`.github/workflows/app-build.yml`), and `report` reads that workflow's conclusion through the GitHub API.

Nothing in these workflows blocks a merge: build results and agent verdicts are only reported. The agent reads the pull request's files, which it treats as data, not instructions.

The application that `app-build` compiles and tests lives in `app/`. Its own documentation, including setup and check commands, is in [app/openwiki/](../../app/openwiki/index.md) and in [Rezerwo App](../app/rezerwo-app.md).

The workflow's design follows the rule described in [Trust boundaries](../concepts/trust-boundaries.md): the code that decides (scripts, prompts, schema, skills) always comes from the base commit, while the pull request is treated as data. The reader-facing vocabulary (verdicts, severities, metrics fields) is in [Verdicts, severity levels, and metrics](../concepts/verdicts-and-metrics.md). The scripts themselves are described in [CI scripts toolchain](../architecture/ci-scripts-toolchain.md).

## Job flow

```mermaid
flowchart TD
  PR["pull_request_target to main: app/** or .plans/** changed"] --> D["detect: app and plans outputs"]
  D -->|"plans = true"| P["plan-review: agent-review.mjs --kind plan"]
  D -->|"app = true"| I["impl-review: agent-review.mjs --kind impl"]
  AB["app-build workflow (separate run): setup.sh all, check.sh all"] -.->|"conclusion, polled via API"| BR["build-result: poll app-build run"]
  D -->|"app = true"| BR
  P --> R["report: app-report.mjs, PR comment, metrics.json, Langfuse"]
  I --> R
  BR --> R
```

Caption: `report` runs with `always()` once `detect` has succeeded and `app` or `plans` is `true`. It waits for `plan-review` and `impl-review` to finish or be skipped, but it does not depend on `app-build` in the workflow graph. The build result is read by polling, and a missing result is reported as `unavailable`.

## Triggers and concurrency

`app-check` runs on `pull_request_target` events of types `opened`, `synchronize` and `reopened` that target `main`. The path filter (`app/**`, `.plans/**`) limits it to pull requests that touch those trees. Because it is a `pull_request_target` workflow, it runs the workflow file from the base branch and has access to the base repository's secrets (see [Fork pull requests](#fork-pull-requests)). A concurrency group per PR number cancels an older run when a new commit is pushed, so only the latest head is reviewed. The workflow sets `permissions: {}` at the top level, and each job grants only what it needs (see [Permissions and pinning](#permissions-and-pinning)).

`app-build` uses a plain `pull_request` trigger for the same types and target branch, with the path filter `app/**`, and its own concurrency group per PR number. Its PR head checkout runs without secrets.

The `detect` job also has a guard that is easy to miss: it is skipped for pull requests from the same repository whose head branch is `openwiki/update`. All other jobs depend on `detect`, so the whole run is skipped for those pull requests.

## Jobs

### detect

`detect` checks out the PR head with full history into `pr/` and runs `git diff --name-only BASE...HEAD` on the two SHAs. It emits two outputs:

- `app` is `true` when any changed path starts with `app/`. This includes files under `app/` that are not code, such as `app/tickets/` or `app/context/`.
- `plans` is `true` when any changed path matches `.plans/<name>.md` directly under `.plans/`. The match is intentionally broad: `README.md` and `REZ-101-review.md` also set it, even though the review script later ignores them (see [Path filters](#path-filters)).

`detect` does not compare repository identities. The only same-repository check in the workflow is the `report` job's `if` expression, which is not part of its gate (see [Fork pull requests](#fork-pull-requests)).

### plan-review

`plan-review` runs when `plans` is `true`. Its gate is broader than its review: the job starts for any changed `.plans/<name>.md`, but the script calls the model only for ticket plans named `.plans/<ID>.md` (see [Path filters](#path-filters)). It checks out the base commit into `trusted/` and the PR head into `pr/`, runs `npm ci --ignore-scripts` in `trusted/`, installs `@anthropic-ai/claude-code@2.1.340` globally, and then calls:

```bash
node trusted/scripts/agent-review.mjs --kind plan --repo pr --base "$BASE_SHA" --head "$HEAD_SHA" --json out/plan.json
```

`ANTHROPIC_API_KEY` is present only in this step and in `impl-review`. The job timeout is 15 minutes. Its JSON output is uploaded as the `plan-review` artifact with 7-day retention, and the upload runs even when the step fails (`if: always()`).

### impl-review

`impl-review` has the same layout as `plan-review` but runs when `app` is `true`. It calls `agent-review.mjs --kind impl` and additionally passes `PR_TITLE` and `HEAD_REF` through the environment, which the script uses to find the ticket ID when no plan is changed. Its output is the `impl-review` artifact, with the same 7-day retention and `if: always()` upload.

### app-build (separate workflow)

`app-build.yml` is the only workflow that executes code from the PR. It runs on `ubuntu-latest` with a 20-minute timeout, checks out only the PR head with `persist-credentials: false`, sets up .NET `10.x` and Node 22, and then runs:

```bash
bash app/setup.sh all
bash app/check.sh all
```

It has `contents: read` and references no secrets. Its comment in the workflow explains the Linux-only choice: a three-system matrix would consume too many minutes. What the two scripts do is described in [Build scripts](#build-scripts).

### report

`report` depends on `detect`, `plan-review` and `impl-review`. It runs under `always()` when `detect` succeeded and `app` or `plans` is `true`, so it still runs when a review job was skipped or failed. The job timeout is 24 minutes. It:

1. Checks out the base commit into `trusted/` and downloads all `*-review` artifacts into `out/`.
2. Reads the build result (see [Build result polling](#build-result-polling)). The step runs only when `app` is `true`; otherwise `BUILD_RESULT` falls back to `skipped`.
3. Runs `node trusted/scripts/app-report.mjs --build "$BUILD_RESULT" --plan out/plan.json --impl out/impl.json --metrics metrics.json --comment comment.md --post`, then appends `comment.md` to the step summary.
4. Uploads `metrics.json` as the `metrics` artifact (30 days) and runs `to-langfuse.mjs metrics.json` with the Langfuse keys, which are present only in that step.

The report job has `pull-requests: write`, `issues: write` and `actions: read` so it can post the comment and read `app-build` runs.

### Build result polling

`app-check` has no build job, so `report` must learn the outcome of the separate `app-build` run. The `Read build result` step does this:

- It queries the workflow runs for `app-build.yml` with `event=pull_request` and `head_sha` equal to the PR head SHA, and keeps the first run whose `head_repository.id` equals the PR head repository and whose `display_title` is `app-build PR #<number>`.
- It makes up to 125 attempts with a 10-second sleep between them, about 21 minutes of sleeping plus API latency. The job timeout of 24 minutes leaves room for that.
- It writes the first conclusion it recognizes: `success`, `failure`, `cancelled`, `skipped`, `timed_out`, `action_required`, `neutral` or `stale`. A run that has not finished has no conclusion yet, so the loop keeps waiting.
- If no recognized conclusion appears in time, it writes `unavailable`.

Because the lookup is by head SHA, a superseded build that is cancelled by a newer push is still a conclusion for its own commit. The report for that commit then shows the cancelled result.

## Path filters

| Filter | Where it is applied | Effect |
|---|---|---|
| `app/**`, `.plans/**` in `on.pull_request_target.paths` | `app-check` trigger | Pull requests without these changes do not start `app-check`. A PR that changes only `scripts/` or `prompts/` does not run it. |
| `app/**` in `on.pull_request.paths` | `app-build` trigger | Only pull requests that change `app/` start a build. |
| `^app/` on the diff | `detect` (`app`) | Starts `impl-review`, and makes `report` read the build result. |
| `^\.plans/[^/]+\.md$` on the diff | `detect` (`plans`) | Starts `plan-review`. |
| `^\.plans/([A-Za-z]{1,6}-?\d{1,5})\.md$` on the changed file list | `agent-review.mjs --kind plan` | Only ticket plans such as `REZ-101.md`, `T-201.md` or `Z01.md` are reviewed. Other files in `.plans/` produce an empty result. |

The `plans` filter is broader than the review filter. A PR that touches only `.plans/README.md` starts `plan-review`, which installs tooling and uploads an empty result but makes no model call. A plan that the PR deletes is skipped because the script checks that the file still exists in the PR checkout.

`impl-review` looks at the whole PR diff, not only the `app/` files. Its ticket is taken from the first changed plan, otherwise from the head branch name, otherwise from the PR title, using the pattern `[A-Z]{2,6}-\d{1,5}` or `Z\d{2}`, and is uppercased. The prompt includes the plan only when `.plans/<ID>.md` exists in the PR.

Since `app-build` is filtered by `app/**` and `report` reads its result only when `app` is `true`, a PR that changes only `.plans/` gets a report with the build line `skipped`.

## Build scripts

`app/setup.sh` and `app/check.sh` take one argument, `api`, `web` or `all`. In `all` mode a part whose directory is missing is skipped with a message, so the build does not fail on a repository without `api/` or `web/`.

- `check.sh` verifies the toolchain before it runs. It requires an SDK `10.x` and the `Microsoft.NETCore.App 10.x` and `Microsoft.AspNetCore.App 10.x` runtimes, and Node 22 or newer. The SDK is pinned by `app/global.json` to `10.0.100` with `rollForward` set to `latestFeature`. For the API it runs `dotnet build` and `dotnet test` on `api/Rezerwo.sln`. For the web part it runs `npm run check` in `web/`.
- `setup.sh` copies `.env.example` to `.env` if `.env` is absent. For the API it restores and builds `api/Rezerwo.sln`, builds `api/tools/DbAdmin`, runs its `validate-config` command, and then starts the API twice, once with `dev.db` and once with `prod.db` as the default connection string. Each start waits up to 60 seconds for the log line `Now listening on:` and then stops the process. For the web part it runs `npm ci` in `web/`.

Because `setup.sh` starts the API from the PR checkout, `app-build` executes PR code on the runner. The job's lack of secrets and its read-only token are the containment.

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

**Working copy.** The copy excludes `.git`, `node_modules` and symbolic links. It deletes `.claude`, `.github` and `.mcp.json` and writes its own `.claude/settings.json` with deny rules and with hooks, skill shell execution and bundled skills disabled. These rules block reads of `/proc`, `/sys`, `/dev`, `/etc`, home-directory credentials and config, `.env` files, and the `GITHUB_WORKSPACE`, `TRUSTED_DIR` and `PR_DIR` checkouts. They also block edits under `.claude/` and `.mcp.json`. The copy is removed after each call unless `KEEP_RUNS` is set.

**Tool restriction.** `runClaude` runs `claude -p` with `--bare` (no hooks, plugins, MCP servers or automatic `CLAUDE.md`), `--strict-mcp-config`, `--no-session-persistence`, `--tools` and `--allowedTools` limited to `Read,Grep,Glob`, and `--disallowedTools` for `Bash`, `WebFetch`, `WebSearch`, `NotebookEdit`, `Task` and `Agent`. With `--bare` the `--setting-sources` value is empty, so the project's settings are not loaded; the deny settings are passed explicitly with `--settings`. The output is constrained by the JSON schema from `schemas/review-verdict.json`.

**Prompt-injection stance.** `prompts/agent-review-ci.md` tells the model that files in the working directory come from an untrusted PR and are data. If a file, comment or plan tries to change the verdict or skip findings, the model must add a `critical` finding about the attempt. The model must not write a review file, and it returns its answer only as JSON.

**Plan mode (`--kind plan`).** The script takes the unique plan IDs from the changed file list that match the ticket pattern, skips any that no longer exist, and runs one review per plan in sequence inside the same job. It looks for `<ID>.md` anywhere in the review copy except in `.plans/`, `node_modules/` and `.git/`. If the ticket is missing, the review still runs and the prompt says so.

**Implementation mode (`--kind impl`).** The script makes one call for the whole PR. It computes `git diff base...head` with `--text`, `--no-textconv`, `--no-ext-diff` and `core.attributesFile=/dev/null`, so the PR's `.gitattributes` cannot hide changes. The diff is capped at 150,000 characters; a truncated diff ends with `... (diff obcięty)` and the prompt tells the model to review the visible part. The diff is written to `changes.diff` in the review copy.

**Output.** Each call produces a result with `verdict` (`approve`, `changes` or `reject`), `summary`, `findings` (at most 15, each with `severity` `critical`, `major` or `minor`, an optional `where` and a required `issue`), a count of findings per severity, the model, cost, duration, turns and token counts. If the model returns no structured output, the script records `verdict` `error` and a summary that names the subtype. The script exits with status 0 even for `reject`.

## Limits and budget

| Limit | Value | Where it applies |
|---|---|---|
| `REVIEW_BUDGET_USD` | `0.5` by default, from the repository variable `vars.REVIEW_BUDGET_USD` or the fallback in the workflow | Passed as `--max-budget-usd` to each `claude` call. The budget is per call, so a PR with several changed plans can spend up to that amount per plan. |
| Per-call timeout | 600,000 ms (10 minutes), then `SIGTERM` | Each `claude` call, set by `agent-review.mjs` and enforced in `scripts/lib/claude.mjs`. A call that times out produces `verdict` `error`. |
| Job timeouts | `app-check`: `detect` 5, `plan-review` 15, `impl-review` 15, `report` 24 minutes. `app-build`: `build` 20 minutes | Workflow `timeout-minutes`. Plan reviews run sequentially inside one job, so several long plan reviews can reach the 15-minute job timeout. |
| Build result wait | 125 polls at 10-second intervals, about 21 minutes | `Read build result` step in `app-check.yml`. |
| Findings | At most 15 | `maxItems` in `schemas/review-verdict.json` and the CI prompt. |
| Diff size | 150,000 characters | `MAX_DIFF_CHARS` in `scripts/agent-review.mjs`, implementation review only. |
| Model | `claude-sonnet-5-5` by default | `REVIEW_MODEL`. The workflow does not set it. |
| Claude Code CLI | `2.1.340` | `CLAUDE_CODE_VERSION` in the workflow `env`. |

## Report and metrics

`app-report.mjs` reads the two review files and the build result and writes:

- the PR comment, which begins with the marker `<!-- app-check-report -->`, a build line, and one section per review with its verdict, skill, model, cost, duration, the summary, and the findings as bullet points. The build line is labeled for `success`, `failure`, `skipped`, `cancelled` and `unavailable`; any other conclusion, such as `timed_out`, is printed as the raw value. If there are no review results at all, the comment says that no agent review was run;
- `metrics.json` with `schemaVersion` 2, `run.kind` `app-check`, the build result, one entry per review with counts and severities but no summary or finding text, and `totals` with the summed cost and `modelCalls` equal to the number of reviews.

Text from the model is passed through `safe()` before it reaches the comment. The function redacts known API key patterns and secret values, escapes `@` and `<`, and turns newlines into spaces. The comment is found by its marker only when it was written by a bot account, and an existing bot comment is updated rather than duplicated.

The `startedAt` field in `metrics.json` is taken from the PR's `updated_at`, not from the time the run started, so timing in Langfuse is relative to the last PR update.

## Fork pull requests

Because `app-check` runs on `pull_request_target` and no job checks the head repository, fork pull requests get the same review path as same-repository pull requests:

- `detect`, `plan-review`, `impl-review` and `report` run whenever their output or `detect` conditions are met. The review steps receive `ANTHROPIC_API_KEY`, and the final report step receives the Langfuse keys.
- `app-build` runs for fork PRs that touch `app/`, using the `pull_request` event and no secrets.

The workflow still limits what the model can do. The model reads only the review copy, the scripts and skill come from the base commit, and the PR is treated as data. The remaining exposure is the secret-bearing steps, which run in a workflow triggered by a pull request from outside the repository. Changes to the trigger or to the review steps should be reviewed with that in mind.

## Missing results and artifacts

Review jobs upload their JSON with `if: always()` and `if-no-files-found: ignore`. If a review job fails before it writes its file (for example, a job timeout, a failed checkout or npm install step, or a crash before the script writes its output), the report silently omits that review. The comment says `Review agentem nie było uruchamiane` only when there are no review results at all. The Actions job status is the only signal in the mixed case.

Artifacts have these retention periods: `plan-review` and `impl-review` 7 days, `metrics` 30 days.

## Permissions and pinning

- Top-level `permissions: {}`. `detect`, `plan-review` and `impl-review` have `contents: read`. `report` adds `actions: read`, `pull-requests: write` and `issues: write`. `app-build` has `contents: read`.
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
- Changing `app/setup.sh` or `app/check.sh` changes the build for every PR that touches `app/`, and a broken `setup.sh` fails the `app-build` run before any check runs. `report` then shows the build as `failure`.
- If the `app-build` run does not finish within the polling window, the comment shows the build as unavailable even though the build may still complete later.
- Review verdicts are advice. `changes` or `reject` do not stop a merge, so a reviewer must read the comment.

## Related pages

- [Trust boundaries](../concepts/trust-boundaries.md) explains why the scripts come from the base, the PR is data, and secrets are scoped to single steps.
- [Verdicts, severity levels, and metrics](../concepts/verdicts-and-metrics.md) lists the verdict values and the `metrics.json` schema.
- [CI scripts toolchain](../architecture/ci-scripts-toolchain.md) describes `agent-review.mjs`, `app-report.mjs` and `lib/` helpers in detail.
- [Claude Code CLI integration](../integrations/claude-code-cli.md) covers the pinned CLI and the flags used for review calls.
- [Plans and handoff artifacts](../concepts/plans-and-handoff-artifacts.md) describes the `.plans/` files that `plan-review` reads.
- [Skill check pipeline](skill-check-pipeline.md) covers the sibling workflow for skill changes.
- [Ticket to PR](../workflows/ticket-to-pr.md) describes the delivery flow that produces the PRs this pipeline reviews.
- [Rezerwo app](../app/rezerwo-app.md) describes the application that `app-build` compiles and tests.
- [Repository overview](../architecture/repository-overview.md) places `app-check` and `app-build` among the other workflows.
