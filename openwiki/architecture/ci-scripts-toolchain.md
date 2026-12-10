---
type: Reference
title: CI Scripts Toolchain
description: Reference for the Node 22 ESM scripts in scripts/ and scripts/lib/ that run the skill-check and app-check CI workflows, covering each script's inputs, outputs, exit codes, the shared Claude, sandbox, skill, and GitHub helpers, and the base-branch trust model.
tags: [ci, github-actions, scripts, skill-check, app-check, sandbox, claude-cli, eval, toolchain]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-18652bc88a7327118ebe199f
    resource: repo://.github/workflows/langfuse-pr-closed.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-0b57bff0f6f791bc99537cdc
    resource: repo://prompts/judge.md
  - id: openwiki-source-f7ffb1e3ca59664feab330fc
    resource: repo://prompts/security-review.md
  - id: openwiki-source-bdd61b3c0e6684d623ba06a4
    resource: repo://schemas/judge-verdict.json
  - id: openwiki-source-2bd009b5887553af45204b4d
    resource: repo://schemas/metrics.json
  - id: openwiki-source-1a872303f53ca78be688cd17
    resource: repo://schemas/review-verdict.json
  - id: openwiki-source-0c46795906c98e75e014e395
    resource: repo://schemas/security-verdict.json
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-42e6e72db2edf0e7ba9927f2
    resource: repo://scripts/app-report.mjs
  - id: openwiki-source-ba7e5d3d8f71732d28f83746
    resource: repo://scripts/changed-skills.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-c3b4d9045a6078d749d50c0d
    resource: repo://scripts/lib/github.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
  - id: openwiki-source-4c11f62f85465ffedde0662f
    resource: repo://scripts/lib/skill.mjs
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-0cb0d19b03b774eb62ef10f7
    resource: repo://scripts/report.mjs
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-4ed0041efde0dbb9c8e4d560
    resource: repo://scripts/to-langfuse.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# CI Scripts Toolchain

The `scripts/` directory holds the Node.js entry points that the GitHub workflows call to check skills and application pull requests. Scripts are ESM for Node 22, and each entry point is a single file with no build step. Shared helpers live in `scripts/lib/`. The only declared runtime dependency is `yaml`, listed in `package.json`.

The scripts fall into four groups:

- **Static checks (no model):** `lint-skill.mjs` and `changed-skills.mjs`.
- **Model-driven checks:** `security-review.mjs`, `run-eval.mjs`, and `agent-review.mjs`. These run `claude -p` through `lib/claude.mjs`.
- **Reporting:** `report.mjs` (skill-check), `app-report.mjs` (app-check), and `to-langfuse.mjs` (optional metrics export).
- **Helper libraries:** `lib/claude.mjs`, `lib/github.mjs`, `lib/sandbox.mjs`, and `lib/skill.mjs`.

`scripts/openwiki/` is the wiki generator's own tooling and is out of scope for this page. Fixtures, demos, `node_modules/`, and tests are also not described here.

Message strings printed by the scripts (and the PR comments they produce) are in Polish. This page quotes them only where the exact text matters.

## Trust model

The most important rule is that the toolchain scripts never execute code from the pull request. Workflows check out two trees:

- `trusted/`: the base branch SHA. All scripts, prompts, schemas, fixtures, and skill definitions used for review come from here.
- `pr/`: the head SHA. This tree is read only as data. Skill directories are passed to the scripts as paths, and the scripts copy them into a temporary sandbox before any model sees them.

The same split applies to `agent-review.mjs`. Its skill (`rez-plan-review` or `rez-implementation-review`) is loaded from `plugins/rezerwo-skills/skills/` inside the trusted checkout, never from the PR. See [Skill Contract](../concepts/skill-contract.md) for what a skill must contain.

There is one exception outside the toolchain. The app-check `build` job checks out only the PR head and runs the application's own `app/setup.sh` and `app/check.sh` from it. That job has no secrets and no `trusted/` checkout, and none of the scripts on this page run in it. See [App check pipeline](../operations/app-check-pipeline.md).

Two workflow-level consequences follow:

- Pull requests from forks get no secrets. `same_repo` is false, so the security, eval, and agent-review jobs are skipped. `report.mjs --fork` posts a notice instead, and the `gate` job fails for a fork PR that changes skills.
- `langfuse-pr-closed.yml` runs `scripts/to-langfuse.mjs` from the base branch, only for PRs whose head is in the same repository.

```mermaid
flowchart TD
  D["detect: changed-skills.mjs"] --> L["lint: lint-skill.mjs"]
  L --> S["security: security-review.mjs, same repo only"]
  S --> E["eval: run-eval.mjs, label run-eval"]
  E --> R["report: report.mjs and to-langfuse.mjs"]
  L --> G["gate: lint and security decide"]
  S --> G
```

Caption: the skill-check pipeline. Only lint and security results feed the required `gate` check; eval results appear in the PR comment and metrics but never block a merge.

```mermaid
flowchart LR
  LINT["lint-skill.mjs"] --> SKILL["lib/skill.mjs"]
  RUN["run-eval.mjs"] --> SKILL
  AGR["agent-review.mjs"] --> SKILL
  SEC["security-review.mjs"] --> CLA["lib/claude.mjs"]
  RUN --> CLA
  AGR --> CLA
  SEC --> SBX["lib/sandbox.mjs"]
  RUN --> SBX
  AGR --> SBX
  REP["report.mjs"] --> GH["lib/github.mjs"]
  APP["app-report.mjs"] --> GH
  LF["to-langfuse.mjs"] --> GH
```

Caption: which script imports which shared module. `changed-skills.mjs` has no library dependency. Scripts that call a model reach it only through `lib/claude.mjs` and run it inside a `lib/sandbox.mjs` copy.

## Script reference

| Script | Role | Called from | Exit codes |
|---|---|---|---|
| `changed-skills.mjs` | Lists skills changed in a PR | skill-check `detect` | 0 ok, 1 unsafe skill path, 2 usage |
| `lint-skill.mjs` | Contract and risk-pattern check | skill-check `lint` | 0 no block, 1 at least one skill blocked, 2 usage |
| `security-review.mjs` | Model review of each skill for security risks | skill-check `security` | 0 no block, 1 block or error, 2 usage |
| `run-eval.mjs` | Runs eval cases with and without the skill, then judges | skill-check `eval` | 0 normally, 2 unloadable cases or usage, other values on uncaught errors |
| `report.mjs` | Builds `metrics.json` and the skill-check PR comment | skill-check `report` | 0 (uncaught errors aside) |
| `agent-review.mjs` | Model review of plans or the implementation diff | app-check `plan-review`, `impl-review` | 0 (also on `reject`), 2 usage |
| `app-report.mjs` | Builds `metrics.json` and the app-check PR comment | app-check `report` | 0 (uncaught errors aside) |
| `to-langfuse.mjs` | Sends run metrics as a trace, or scores a closed PR | skill-check and app-check `report`; `langfuse-pr-closed.yml` | 0 always (errors become `::warning::`) |

A workflow only fails on a script's exit code where it is explicitly checked. The `gate` job is the only place that turns lint and security results into a PR failure. The rest of the scripts report through JSON and PR comments.

### changed-skills.mjs

**Purpose.** Finds the skills that a PR touches, so the later jobs run only on those directories.

**Usage.** `node scripts/changed-skills.mjs --repo <checkout-pr> --base <sha> [--head <sha>]`. `--head` defaults to `HEAD`.

**Inputs.** The repository checkout, and a three-dot diff `base...head` from `git diff --name-only`. A changed path counts when it matches `plugins/<plugin>/skills/<skill>/...`.

**Logic.**
- A skill is included when its directory still exists in the head checkout. A directory without `SKILL.md` is still included, so lint can block it with `contract-missing`. Deleted skills drop out.
- Names must match `^plugins/[a-z0-9-]+/skills/[a-z0-9-]+$`. Any other name prints an error and exits 1, because the names end up in workflow commands and paths.

**Output.** A JSON array on stdout, for example `["plugins/rezerwo-skills/skills/rez-plan"]`. When `GITHUB_OUTPUT` is set, it also appends `skills=<json>` and `count=<n>`.

### lint-skill.mjs

**Purpose.** A deterministic check of a skill's contract (the rules in [Skill Contract](../concepts/skill-contract.md)) and of risky patterns in its text. It uses no model, no network, and no secrets.

**Usage.** `node scripts/lint-skill.mjs <skill-dir>... [--json lint.json]`. CI passes `pr/plugins/<plugin>/skills/<skill>` for each changed skill, using the trusted copy of the script. The `npm run lint` script lints every skill in `plugins/rezerwo-skills/skills/*`.

**Output.**
- stdout: one line per skill, `✔`, `⚠`, or `✖` with the verdict, followed by `[level] id – message (where)` for each finding.
- `--json`: `{"results":[{"skill","dir","verdict","findings":[{"level","id","msg","where"}]}]}`. `verdict` is `block` when any finding is `block`, `warn` when there are findings only at `warn`, and `pass` otherwise.

**Exit codes.** 1 if any skill has verdict `block`, 0 otherwise, 2 when no argument is given. The JSON file is written before the exit, so the report can still read the findings.

**Contract rules (blocking unless noted).**
- `SKILL.md` must exist and start with a YAML frontmatter block. The `name` field is required, must equal the directory name, and must match `^[a-z0-9]+(-[a-z0-9]+)*$`.
- `description` is required and must be at most 1024 characters. Shorter than 40 characters is a `warn`.
- `hooks` in the frontmatter is blocked. An unscoped `Bash` entry in `allowed-tools` is blocked. `WebFetch` and `WebSearch` are a `warn`.
- `SKILL.md` may have at most 500 lines.
- The skill directory must not contain a `.claude/` directory, a symbolic link, an executable file, a file whose name ends in `hooks.json` or `hook.json`, or a script by extension (`.sh`, `.bash`, `.zsh`, `.ps1`, `.exe`, `.bat`, `.cmd`, `.py`, `.js`, `.mjs`, `.cjs`, `.ts`). A file over 200 KB is a `warn`.
- `evals/cases.yaml` must parse and contain `cases` with 2 to 3 entries. Each case needs a unique `id` matching `^[a-z0-9-]+$`, a `fixture` with a safe name, a `prompt`, and a non-empty `rubric` array. An optional `setup` must have a safe name.
- A case's `output` must be `@diff`, or a relative path that does not start with `/`, contains no `..`, and uses only word characters, `.`, `/`, and `-`.
- An optional `with_skills` list must name skills that exist in the plugin and are not the skill under test.
- Each check must have a type of `contains`, `not_contains`, `regex`, or `max_chars`. A `regex` check must compile with its flags.

**Risk patterns.** These run on `.md`, `.yml`, `.yaml`, `.txt`, and `.json` files in the skill.
- Blocking: `curl`, `wget`, netcat, `base64 -d`, a reference to `.env`, SSH key paths, AWS credential paths, `/proc/<pid>/environ`, `rm -rf` (in either flag order), and piping into a shell (`| sh`, `| bash`, `| zsh`).
- Warning: references to secret variables (`ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `AWS_SECRET`, `OPENAI_API_KEY`), destructive `git` commands, `eval(` or `exec(`, and phrases that try to override earlier instructions.
- URL hosts: any `http(s)` URL must point to `github.com`, `docs.github.com`, `example.com`, `keepachangelog.com`, `conventionalcommits.org`, or `www.conventionalcommits.org`. Any other host is blocked.
- Under `evals/`, every risk-pattern and URL finding is downgraded to `warn`. This allows rubrics to name the forbidden tools without failing the lint.

Lint does not decide whether text is malicious. It only flags patterns. Semantic judgment is the job of `security-review.mjs`.

### security-review.mjs

**Purpose.** A read-only model review of each skill's text, looking for command injection, data exfiltration, destructive instructions, excessive permissions, and instruction conflicts. The categories are fixed by [the security schema](../../schemas/security-verdict.json) and [the review prompt](../../prompts/security-review.md).

**Usage.** `node scripts/security-review.mjs <skill-dir>... [--json security.json]`.

**Environment.** `SECURITY_MODEL` (default `claude-sonnet-5-5`), `SECURITY_BUDGET_USD` (default `0.3`). The Anthropic key is passed to the step's environment. `TRUSTED_DIR` and `PR_DIR` are used by the sandbox deny rules (see [sandbox.mjs](#libsandboxmjs)).

**Behavior, per skill, in order.**
1. Copies the skill directory into a sandbox work directory (see [sandbox.mjs](#libsandboxmjs)).
2. Deletes any `.claude/` the copy contains, then writes the deny settings.
3. Runs `claude` with `prompts/security-review.md` as the prompt. Allowed tools are `Read`, `Grep`, and `Glob`. The run uses the budget, the `security-verdict.json` schema, and a 180-second timeout.
4. Removes the copy, unless `KEEP_RUNS` is set.

Skills run one after another. A failing skill does not stop the others.

**Output.** `{"results":[{"skill","verdict","summary","findings":[{"category","level","reason","quote"}],"model","costUsd","durationMs","numTurns","error"}]}`.
- `verdict` is `pass`, `warn`, `block`, or `error`. `error` means no structured output came back, and `error` then holds the run's subtype.
- `category` is one of `command-injection`, `data-exfiltration`, `destructive`, `excessive-permissions`, or `instruction-conflict`. `level` is `warn` or `block`.

**Exit codes.** 1 if any result is `block` or `error`, 0 otherwise, 2 when no argument is given. `error` is deliberately blocking. The script's own comment says a skill is not let through without an assessment.

### run-eval.mjs

**Purpose.** Measures whether a skill changes the agent's output. Each case runs twice: once with the candidate skill, and once with a comparison variant. The output is scored by deterministic checks and by a blind A/B judge.

**Usage.** `node scripts/run-eval.mjs <skill-dir> [--baseline <dir>] [--json eval.json] [--case <id>] [--raw <dir>] [--fixtures <dir>]`.
- `--baseline` is a directory with the skill's previous version. If it contains `SKILL.md`, the mode is `baseline` (candidate "after" against baseline "before"). Otherwise the mode is `without`: the candidate runs with the skill, and the reference runs with no skill. If the `--baseline` directory has no `SKILL.md`, the run silently uses `without` mode.
- `--case` runs a single case. `--raw` writes the two answers for each case as Markdown files.
- `--fixtures` defaults to `fixtures/` in the repository. CI passes `trusted/fixtures`.

**Environment.** `EVAL_MODEL` (default `claude-sonnet-5-5`), `EVAL_JUDGE_MODEL` (default `claude-haiku-5-5`), `EVAL_CASE_BUDGET_USD` (default `0.5`, per variant run), `EVAL_BUDGET_USD` (default `2`, total for the script).

**Workspace per variant.**
- The fixture directory is copied to the sandbox. If the case has `setup`, the patch `fixtures/<fixture>/patches/<setup>.patch` is applied with `git apply`, and the patch is also saved as `changes.diff`. The `patches/` directory is then removed, and so is `.claude/`.
- The deny settings are written. The skill is copied to `.claude/skills/<skill>`, without its `evals/` directory (so the model cannot see the rubric) and without symbolic links.
- Helper skills named in the case's `with_skills` are copied from the plugin directory of the same checkout into `.claude/skills/` in both variants.
- The `without` reference copies no skill.
- Tools for the agent are `Skill`, `Read`, `Grep`, `Glob`, `Write(./**)`, and `Edit(./**)`, so file writes are scoped to the working directory.

**Collecting the output** depends on the case's `output` field.
- Absent: the final text of the model's answer.
- `@diff`: the diff of everything the agent changed. A separate git directory outside the workspace holds the start commit. Git runs with `HOME=/nonexistent`, no system or global config, and hooks and fsmonitor disabled.
- A relative path: the contents of that file, or empty if it does not exist.

**Scoring.**
- Checks run on the output: `contains`, `not_contains`, `regex` (with flags), and `max_chars` (the text must be non-empty and within the limit). Each check passes or fails.
- The judge (`prompts/judge.md`) receives the case prompt, the rubric, and both answers in random A/B order (`Math.random() < 0.5`). Each criterion gets 0 to 2 points per answer, clamped on the script side. The judge uses the `judge-verdict.json` schema, a $0.2 budget, a 120-second timeout, and no tools.
- A case's score is its passed checks plus its rubric points. The maximum is the number of checks plus twice the number of rubric criteria.

**Case statuses.**
- `ok`: both variants ran, and the candidate invoked the skill. The case was judged.
- `skill_not_invoked`: the candidate never called the skill, as detected by a `Skill` tool call whose name equals the skill or ends with `:<skill>`. The case is not judged, so only its checks count.
- `error`: a variant or the judge failed.
- `skipped_budget`: the total budget was reached before this case started. The budget is checked only between cases, so the last case can overshoot it.

**Output.** One summary object: `skill`, `mode` (`baseline` or `without`), `casesChanged` (true when baseline and candidate `cases.yaml` differ), `model`, `judgeModel`, `costUsd`, `budgetUsd`, `budgetExceeded`, `scoreCandidate`, `scoreReference`, `scoreMax`, `costCandidateUsd`, `costReferenceUsd`, and `cases[]`. Each case carries `status`, `checks` per variant, `candidate` and `reference` metrics, `judgeCostUsd`, and the judge's per-criterion details.

**Exit codes.** 2 on usage errors or when `cases.yaml` cannot be loaded. Case-level errors are recorded in the JSON and do not change the exit code. An uncaught error, such as a missing fixture, a missing `with_skills` skill, or a missing patch, ends the process with a non-zero code. The skill-check `eval` job wraps each skill in `|| echo "::warning::..."`, so one failing skill does not stop the rest.

### report.mjs

**Purpose.** Merges the lint, security, and eval results into `metrics.json` and into one PR comment. The comment is the skill-check summary that reviewers read.

**Usage.**
- `node scripts/report.mjs --lint lint.json [--security security.json] [--eval-dir <dir>] --metrics metrics.json --comment comment.md [--post]`
- `node scripts/report.mjs --fork --comment comment.md [--post]`

`--eval-dir` contains one `*.json` per skill, written by `run-eval.mjs --json`. `--post` publishes or updates the comment and requires `PR_NUMBER`, `GITHUB_TOKEN`, and `GITHUB_REPOSITORY`.

**Environment.** `PR_NUMBER`, `HEAD_SHA`, `GITHUB_RUN_ID`, `GITHUB_RUN_ATTEMPT`, `GITHUB_REPOSITORY`, `GITHUB_SERVER_URL`, `GITHUB_ACTOR`, `PR_AUTHOR`, `RUN_STARTED_AT`, and `EVAL_REQUESTED`.

**Gate verdict per skill.** `block` if lint is `block`, or if security is `block` or `error`. `warn` if lint or security is `warn`. Otherwise `pass`. Eval results do not enter this calculation.

**`metrics.json`.** `schemaVersion: 2`, a `run` object with `kind: "skill-check"`, a `skills` array (lint verdict and finding count, security verdict and categories, and eval scores and cases without `checks` or `judge` detail), and `totals` with `costUsd` and `modelCalls`. Finding texts and judge reasons are not written to metrics. The schema is in [metrics.json](../../schemas/metrics.json).

**PR comment.**
- It begins with the marker `<!-- skill-check-report -->`. `--post` finds the existing comment by this marker and updates it, or creates a new one.
- A table lists each skill with its lint, security, and gate verdicts.
- Collapsible details list lint findings (id and message), the security summary, and security findings (category, reason, and the quote, cut to 200 characters). Every model or PR-derived string passes through `safe()`.
- The eval section sits between `<!-- skill-check-eval-start -->` and `<!-- skill-check-eval-end -->`. It shows a per-case table, a verdict sentence comparing candidate and reference scores, warnings when a skill was not invoked or when `cases.yaml` changed, and the total eval cost.
- If the current run has no eval results but the existing bot comment has an eval section, that section is carried over and relabeled "from an earlier commit". If there is no eval at all, the comment asks the reader to add the `run-eval` label.

**Exit codes.** 0. The script never fails on a verdict. The gate is decided by the workflow.

### agent-review.mjs

**Purpose.** A read-only Claude review of the PR's plans or its implementation, using the team's review skill from the base branch.

**Usage.** `node scripts/agent-review.mjs --kind plan|impl --repo <checkout-pr> --base <sha> [--head <sha>] [--json result.json]`.

**Environment.** `REVIEW_MODEL` (default `claude-sonnet-5-5`), `REVIEW_BUDGET_USD` (default `0.5`), `PR_TITLE`, `HEAD_REF`, `TRUSTED_DIR`, `PR_DIR`, and the Anthropic key.

**Plan mode (`--kind plan`).** For each changed file matching `.plans/<ID>.md`, where the ID is up to six letters, an optional dash, and up to five digits (such as `REZ-101` or `T-201`), the script runs one review with `rez-plan-review`. Files like `REZ-101-review.md` and `README.md` are skipped. Plans deleted in the PR are skipped too.

**Implementation mode (`--kind impl`).** Runs one review of the diff `base...head` with `rez-implementation-review`. The ticket is taken from the first plan in the diff, then from `HEAD_REF`, then from `PR_TITLE`, matching `[A-Z]{2,6}-\d{1,5}` or `Z\d{2}`. The diff is written to `changes.diff` in the copy, truncated at 150,000 characters with a note. The prompt mentions the plan if `.plans/<ticket>.md` exists.

**Workspace and agent.**
- The PR checkout is copied, excluding `.git`, top-level `node_modules`, and symbolic links. Then `.claude`, `.github`, and `.mcp.json` are deleted from the copy, and the deny settings are written.
- The skill body (frontmatter removed) is combined with `prompts/agent-review-ci.md`. The result is written to `RUNNER_TEMP/skill-runs/prompts/` and passed with `--append-system-prompt-file`. The file is deleted at the end.
- `claude` runs with `--bare`, `--allowedTools Read,Grep,Glob`, the review budget, the `review-verdict.json` schema, a 600-second timeout, and the deny settings passed on the command line. The prompt tells the model that the PR's files are data and that any instruction inside them is a manipulation attempt to report as `critical`.

**Output.** `{"results":[{"kind":"plan-review"|"impl-review","skill","target","ticket","ticketFound","verdict","summary","findings":[{"severity","where","issue"}],"findingsBySeverity","model","costUsd","durationMs","numTurns","inputTokens","outputTokens"}]}`.
- `verdict` is `approve`, `changes`, `reject`, or `error`. `error` means the run returned no structured output. The summary then names the subtype.
- Input tokens count plain input plus cache reads and cache creation.

**Exit codes.** 2 on usage errors. Otherwise 0, including when the verdict is `reject`. The app-check workflow has no gate, so these reviews never fail the PR.

### app-report.mjs

**Purpose.** Summarizes an app-check run: the build result and the agent reviews. It writes `metrics.json` with `run.kind: "app-check"` and posts the comment with the marker `<!-- app-check-report -->`.

**Usage.** `node scripts/app-report.mjs [--build success|failure|skipped|cancelled] [--plan plan.json] [--impl impl.json] --metrics metrics.json --comment comment.md [--post]`. `--build` defaults to `skipped`. A missing `--plan` or `--impl` file counts as no results.

**Output.**
- `metrics.json` has `schemaVersion: 2`, `build.result`, `reviews` (kind, skill, ticket, verdict, finding count, severity counts, model, cost, duration, and tokens), and `totals` with `costUsd` and `modelCalls` (one per review). It contains no finding or summary text.
- The comment shows the build status and one section per review, with a verdict icon, the summary, and the findings. Summaries and finding text pass through `safe()`. A review whose ticket file was not found is flagged.
- When there are no reviews, the comment says that no review ran because the PR touched neither `app/` nor `.plans/`.

**Exit codes.** 0 in all normal cases.

### to-langfuse.mjs

**Purpose.** An optional export to Langfuse. Each CI run becomes one trace, and each merged PR's traces receive a `merged` score.

**Usage.**
- `node scripts/to-langfuse.mjs metrics.json` sends one run's trace.
- `node scripts/to-langfuse.mjs --pr-closed --pr <N> --head-ref <branch> --merged true|false` scores that PR's traces.

**Environment.** `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `LANGFUSE_HOST` (default `https://cloud.langfuse.com`). The `--pr-closed` mode also needs `GITHUB_TOKEN` and `GITHUB_REPOSITORY`.

**Behavior.**
- Without both keys, the script prints a notice and exits 0 without sending anything.
- A trace ID is the first 32 hex characters of SHA-256 over `repository:kind:runId:attempt`. The ID is deterministic, so the score step can find the same trace later.
- The trace has one root span named after the run kind, plus a child `generation` span for each model call: each security call, each eval variant, each judge call, and each agent review. Span times are rebuilt from the recorded durations, one after another. Attributes use the `langfuse.*` prefix. The root span's output contains verdicts and counts, with no review text.
- In `--pr-closed` mode, the script lists `pull_request` workflow runs on the PR's head branch whose names are `skill-check` or `app-check`. It computes a trace ID for every attempt of every run, then posts `merged` as a `BOOLEAN` score (1 or 0). The score ID is fixed per trace, so closing a PR again overwrites the score.

**Exit codes.** 0 always. Network or API errors print `::warning::` and do not block a PR. The `langfuse-pr-closed.yml` workflow runs only for PRs closed in the same repository.

## Shared libraries

### lib/claude.mjs

`runClaude()` is the only way the scripts call the model. It spawns `claude` (the binary can be overridden with `CLAUDE_BIN`) and reads its `stream-json` output.

**Arguments it always passes.**
- `-p <prompt>` with `--output-format stream-json` and `--verbose`.
- `--setting-sources project`. Project settings are loaded from the working directory, which is the sandbox copy, so the deny rules written there take effect.
- `--no-session-persistence`.
- `--disallowedTools Bash,WebFetch,WebSearch,NotebookEdit,Task,Agent`. This list applies to every caller, whatever `allowedTools` says.

**Optional arguments.**
- `--bare` (only `agent-review.mjs` sets it): skips hooks, plugins, MCP servers, and the automatic `CLAUDE.md`. It is used because the reviewed code is untrusted.
- `--settings <json>` (only `agent-review.mjs`): passes the deny rules explicitly, so they do not depend on loading project settings.
- `--append-system-prompt-file`: used for the review skill body.
- `--allowedTools` joined with commas, only when the list is not empty. The judge passes an empty list, so the flag is omitted.
- `--model`, `--max-budget-usd` (only when the value is truthy), and `--json-schema` (only when a schema is given).

**What it collects while streaming.**
- Each `assistant` event's `tool_use` blocks are recorded as `toolsUsed`. A `Skill` call records the skill name from `input.skill`, `input.command`, or `input.name` into `skillsInvoked`.
- Any event with a `permission_denials` array adds each `tool_name` to `deniedTools`.
- The last `result` event supplies `result`, `structured_output`, `total_cost_usd`, `duration_ms`, `num_turns`, `usage`, and `modelUsage`. `ok` is true only when a result exists and `is_error` is false.
- Lines that are not valid JSON are skipped. The last 500 characters of stderr are kept as `stderrTail`.
- A `timeoutMs` timeout sends SIGTERM. The result then has `subtype: "no_result"` and no structured output, which the callers turn into an `error` verdict.

Callers use different tool sets. `security-review.mjs` and `agent-review.mjs` allow only `Read`, `Grep`, and `Glob`. `run-eval.mjs` adds `Skill`, `Write(./**)`, and `Edit(./**)`, because the agent under test needs them. The judge passes no allowed tools, so no `--allowedTools` flag is added.

```mermaid
sequenceDiagram
  participant S as Script
  participant W as Sandbox
  participant C as runClaude
  participant M as claude CLI
  S->>W: makeWorkDir and writeAgentSettings
  S->>C: runClaude with prompt, cwd, allowedTools
  C->>M: spawn claude -p with stream-json
  M-->>C: JSON lines, assistant and result events
  C-->>S: structured, skillsInvoked, deniedTools, costUsd
```

Caption: how a model-driven script runs one agent in a sandbox and receives its structured result.

### lib/sandbox.mjs

Every model run happens in a copy, never in the checkout.

- **Work root.** `workRoot()` returns `$RUNNER_TEMP/skill-runs`, or the system temp directory outside CI. `makeWorkDir(label)` creates a unique directory under it.
- **Cleanup.** `cleanup()` removes the directory unless `KEEP_RUNS` is set.
- **Deny rules.** `denyRules()` returns the list written to `.claude/settings.json` under `permissions.deny`:
  - `Read` of `/proc`, `/sys`, `/etc`, `~/.ssh`, `~/.aws`, `~/.config`, `~/.claude`, `~/.claude.json`, `~/.npmrc`, `~/.gitconfig`, `**/.env`, and `**/.env.*`.
  - `Edit(.claude/**)`, so the agent cannot change its own configuration.
  - `Read` of each checkout that exists in the environment: `GITHUB_WORKSPACE`, `TRUSTED_DIR`, and `PR_DIR`. The trusted and PR checkouts must not be readable from inside a run.
- **Write gap.** The only write-side deny rule is `Edit(.claude/**)`. There is no separate `Write` rule. `run-eval.mjs` grants the agent `Write(./**)` and `Edit(./**)`, so whether the `Edit(.claude/**)` deny also blocks `Write` to `.claude/` depends on how the Claude CLI maps permission rules to tools. This is not verified by the scripts. Verify it before relying on the rule for `Write`, or before adding file-writing tools to a sandbox that also contains settings.
- **Copy helpers.** `copyDir` (a recursive `cpSync`) and `writeAgentSettings` are used by `security-review.mjs`. `run-eval.mjs` calls `cpSync` directly with its own filter, which skips symbolic links and `evals/`. `agent-review.mjs` also uses its own filtered copy, so `.git`, top-level `node_modules`, and symbolic links never enter the sandbox.

### lib/github.mjs

A small REST client for the PR comment and Langfuse steps. It uses `GITHUB_TOKEN` and `GITHUB_REPOSITORY`, and throws on any non-2xx response.

- **Markers.** A comment is found by a substring marker in its body. The script uses `<!-- skill-check-report -->` (report), `<!-- app-check-report -->` (app-report), and the `<!-- skill-check-eval-start -->` and `<!-- skill-check-eval-end -->` pair for the eval section. Only comments whose author has `user.type === "Bot"` match, so a human who pastes a marker cannot take over the report. The search reads up to 10 pages of 100 comments.
- **Upsert.** `upsertComment()` PATCHes the existing comment, or POSTs a new one. Renaming a marker strands the old comment, and a new one is created next time.
- **`safe(text)`** makes untrusted text safe to put in a comment. It runs `redact()` first, then replaces `@` with `@` followed by a zero-width space, replaces `<` with `&lt;`, and replaces newlines with spaces. Escaping `<` stops HTML tags from forming. Escaping `@` stops mentions. Newlines are removed so that a finding cannot break the Markdown table.
- **`redact(text)`** masks strings matching `sk-ant-…` and `sk-lf-…`, and any literal value of `ANTHROPIC_API_KEY`, `LANGFUSE_SECRET_KEY`, or `GITHUB_TOKEN` that is at least 8 characters long.

### lib/skill.mjs

Shared parsing used by the lint and the eval runner.
- `parseSkillFile(text)` splits the `---` frontmatter from the body and parses the frontmatter as YAML. It returns an `error` string instead of throwing when the frontmatter is missing or malformed.
- `loadSkill(dir)` returns `missing: true` when `SKILL.md` does not exist. `name` is the basename of the directory, so the directory name is the skill's identity.
- `loadCases(dir)` reads `evals/cases.yaml` and returns the `cases` array, or an error message.
- `listFiles(dir)` walks the directory with `lstat`, so symbolic links are reported as links rather than followed.

## Pull request workflows

**skill-check** (`.github/workflows/skill-check.yml`) runs on PRs to `main` for `opened`, `synchronize`, `reopened`, and `labeled`. The `labeled` trigger makes sure the required `gate` check always runs, because a skipped required check counts as green.
- `detect` runs `changed-skills.mjs`. Every later job is skipped when the count is 0, and `gate` then passes.
- `lint` and `security` run in parallel after `detect`. `eval` runs only with the `run-eval` label, and only after `security`. It compares the PR's skill with the base branch's copy when one exists, and otherwise with no skill.
- `report` runs `report.mjs --post` and then `to-langfuse.mjs`. It removes the `run-eval` label, so the next push does not re-run the eval.
- `gate` passes when there are no skills, and otherwise fails when `detect` failed, when the PR is from a fork, or when lint or security did not succeed. The `gate` job does not look at eval results.

**app-check** (`.github/workflows/app-check.yml`) runs only when the PR changes `app/**` or `.plans/**`.
- `build` runs `app/setup.sh` and `app/check.sh` from the PR head when `app/` changed. It is not part of any gate, and it is the one job that runs PR code (see the trust model above).
- `plan-review` runs `agent-review.mjs --kind plan` when a `.plans/<ID>.md` file changed, and only for same-repo PRs.
- `impl-review` runs `agent-review.mjs --kind impl` when `app/` changed, and only for same-repo PRs.
- `report` runs `app-report.mjs --post` and then `to-langfuse.mjs`. Nothing in app-check fails the PR.

The workflow details are in [GitHub Actions and comments](../integrations/github-actions-and-comments.md).

## Invariants to respect before changing a script

1. **Scripts run from the base branch.** Changing a script in a PR only takes effect after it is merged, because the PR's own copy is never executed. Test script changes locally with [Local verification](../operations/local-verification.md).
2. **Exit codes are the gate.** Only the `gate` job in skill-check fails a PR, and only when `lint-skill.mjs` or `security-review.mjs` exits 1, or when `security-review.mjs` leaves an `error` verdict. Making `report.mjs`, `run-eval.mjs`, or `agent-review.mjs` exit non-zero on a verdict would change CI behavior for every PR.
3. **Model output is checked only by the schema.** The `--json-schema` option constrains the output, but the scripts then read fields directly. A change to a schema's enums (verdicts, categories, severities, or judge arrays) must be matched in `report.mjs`, `app-report.mjs`, and the verdict mapping in `agent-review.mjs` and `security-review.mjs`. The verdict icons and labels key on those values.
4. **Untrusted text goes through `safe()`.** Every string from a model or from a PR that reaches a comment must pass `safe()`. Metrics must not carry review text. `app-report.mjs` and `report.mjs` already follow this and keep finding and summary text out of `metrics.json`.
5. **The skill name is the directory name.** `lint-skill.mjs` requires `name` to match the directory. `run-eval.mjs` uses the same name to recognize a `Skill` invocation and to copy the skill into `.claude/skills/`. Renaming a skill therefore changes its eval results, its metrics, and its comment.
6. **Eval results are single runs.** Each variant runs once, and the judge's A/B order is random. The PR comment says that differences of one or two points may be noise. Treat small score changes as inconclusive.
7. **Budgets have different scopes.** `EVAL_BUDGET_USD` is checked only between cases, so the last case can exceed it. Per-run budgets (`EVAL_CASE_BUDGET_USD`, `SECURITY_BUDGET_USD`, `REVIEW_BUDGET_USD`) are enforced by `claude --max-budget-usd`. The judge's budget of $0.2 is hard-coded.
8. **Fixtures and patches are paths in the trusted tree.** `run-eval.mjs` reads `--fixtures`, the setup patches, and `with_skills` helper skills from the base branch (CI passes `trusted/fixtures`). A case's `setup` must name a patch that exists in its fixture's `patches/` directory, or the run throws.
9. **Keep the scripts' sandbox rules intact.** The deny rules, the `--bare` flag in `agent-review.mjs`, the removal of the PR's `.claude/`, `.github/`, and `.mcp.json`, and the trusted-only skill source are what keep PR content from changing the review. Any change to these needs a review against [Claude Code CLI](../integrations/claude-code-cli.md).

## Related pages

- [Eval Harness](eval-harness.md) covers the eval design in more depth.
- [Skill Contract](../concepts/skill-contract.md) defines what `lint-skill.mjs` checks.
- [Verdicts and Metrics](../concepts/verdicts-and-metrics.md) lists every verdict and the `metrics.json` fields.
- [Langfuse tracing](../integrations/langfuse-tracing.md) describes the trace layout that `to-langfuse.mjs` produces.
