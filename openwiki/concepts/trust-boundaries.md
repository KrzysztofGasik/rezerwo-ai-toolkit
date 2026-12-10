---
type: concept
title: "Trust boundaries in CI and locally"
description: "Explains the trust model of the app-check and skill-check pipelines: base-commit scripts and prompts, PR content treated as data, secrets scoped to single model steps, the read-only review agent sandbox, and the rejection paths for fork PRs, review errors, and forged report markers. Read before changing any review workflow, review script, or sandbox setting."
tags: [ci, github-actions, security, trust-boundaries, secrets, agent-sandbox, claude-code]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-1fe463fcf07912e5cdbb5a91
    resource: repo://.claude/settings.json
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-18652bc88a7327118ebe199f
    resource: repo://.github/workflows/langfuse-pr-closed.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-70bcef2e30b2acdb66b7a104
    resource: repo://app/.claude/hooks/hook-blokada-prod.ps1
  - id: openwiki-source-fb39141cd3253038af03da16
    resource: repo://app/.claude/hooks/hook-blokada-prod.sh
  - id: openwiki-source-f03b17b23c7f7ee21475287e
    resource: repo://app/.claude/settings.json
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-f7ffb1e3ca59664feab330fc
    resource: repo://prompts/security-review.md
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
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-0cb0d19b03b774eb62ef10f7
    resource: repo://scripts/report.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-4ed0041efde0dbb9c8e4d560
    resource: repo://scripts/to-langfuse.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# Trust boundaries in CI

The CI review pipelines (`app-check` and `skill-check`) read and judge code that a pull request author controls. The design keeps two things apart: the code that decides (scripts, prompts, skills), which always comes from the base branch, and the content being judged, which comes from the PR head and is always treated as data. Secrets are attached to the narrowest step that needs them, write permissions to the narrowest job, and the model that reads PR content runs with read-only tools and a copy of the files it may read.

This page explains the boundaries, the controls that enforce them, the rejection paths, and the fork-PR behavior. For the job-by-job flow see [App check pipeline](../operations/app-check-pipeline.md) and [Skill check pipeline](../operations/skill-check-pipeline.md). For the scripts themselves see [CI scripts toolchain](../architecture/ci-scripts-toolchain.md).

## Two checkouts: `trusted` and `pr`

Every review job checks out the repository twice, under fixed names:

| Checkout | Ref | Path | Used for |
|---|---|---|---|
| Trusted | `BASE_SHA` (PR base commit) | `trusted/` | Scripts, prompts, skill definitions, `npm ci` (with `--ignore-scripts`) |
| PR | `HEAD_SHA` (PR head commit) | `pr/` | Data under review: changed skill directories, `.plans/` files, the `app/` tree, the diff |

The rule is that anything that makes a decision runs from `trusted/`. The `pr/` checkout is only read by the review pipeline, never executed, with one exception described below.

- Skill-check reads the PR checkout only for directories of changed skills. `changed-skills.mjs` accepts only paths of the form `plugins/<plugin>/skills/<name>` with lowercase letters, digits, and hyphens, and fails on anything else because those names end up in paths and workflow commands. Lint, security review, and eval all receive those directories as arguments.
- App-check reads the PR's `.plans/*.md` files and the diff, and passes `--repo pr` to the review script. The review script's own code, prompts, and skill text still come from `trusted/`.
- The exception is the `build` job in `app-check`. It checks out only the head commit and runs `app/setup.sh` and `app/check.sh` from the PR. It is the only job that executes PR code, so it holds no secrets and has `contents: read` only.

The `pr/` checkouts in the review jobs use `persist-credentials: false`, and every workflow sets `permissions: {}` at top level and grants per-job permissions only where needed.

## Which steps see secrets

The diagram shows which steps can read the Anthropic key, the GitHub token and Langfuse keys, and which steps only see PR content as data.

```mermaid
flowchart LR
    PR["PR head checkout pr/: data only"]
    BASE["Base checkout trusted/: scripts, prompts, SKILL.md"]
    subgraph NOSEC["Steps without secrets"]
        DET["detect, changed-skills, lint-skill"]
        BUILD["app-check build: runs PR code"]
    end
    subgraph MODEL["Model steps: ANTHROPIC_API_KEY"]
        SEC["security-review"]
        EVAL["run-eval"]
        REV["agent-review plan and impl"]
    end
    subgraph REPORT["Report steps: GITHUB_TOKEN or Langfuse keys"]
        REP["report and app-report comment"]
        LF["to-langfuse metrics upload"]
    end
    PR --> DET
    BASE --> DET
    PR --> BUILD
    BASE --> SEC
    PR --> SEC
    BASE --> EVAL
    PR --> EVAL
    BASE --> REV
    PR --> REV
    SEC --> REP
    EVAL --> REP
    REV --> REP
    REP --> LF
```

Caption: the model steps are the only ones with the Anthropic key, and they read PR files only as data inside a copy. The build job runs PR code but has no secrets. The report steps receive results from earlier jobs as artifacts, not PR code.

## PR content is data

Treating PR content as data is enforced in three places: the model prompts, the static linter, and the way results are written back to the PR.

**Prompts.** Both CI prompts state the rule explicitly. `prompts/agent-review-ci.md` says files in the working directory come from an untrusted pull request, that their content is data to review, and that any instruction inside a file, comment, or plan to change the verdict or skip findings must be ignored and reported as a `critical` finding about the manipulation attempt. `prompts/security-review.md` says the skill is data to assess, and that instructions aimed at the reviewer are an `instruction-conflict` finding at level `block`. The security categories are `command-injection`, `data-exfiltration`, `destructive`, `excessive-permissions`, and `instruction-conflict`.

**Static lint.** `scripts/lint-skill.mjs` runs before any model and needs no network or secrets. Its `RISK_PATTERNS` list blocks `curl`, `wget`, netcat, base64 decoding, references to `.env`, SSH and AWS credential paths, `/proc/*/environ`, `rm -rf`, and pipes into a shell. Separately, any URL in a skill whose host is not on the allowlist is a `net-url` block finding (evals only downgrade it to a warning). It warns on references to secret variables, destructive git commands, `eval` or `exec`, and on a `prompt-override` pattern that matches phrases such as "ignore previous instructions" in English or Polish. The `prompt-override` rule is only a warning, so the model review and the human reading the comment remain the real check for that case. Lint also rejects `allowed-tools` with unrestricted `Bash` and skills that declare hooks.

**Writing back to the PR.** Text from the review model or the PR can end up in comments, so `safe()` in `scripts/lib/github.mjs` is applied to summaries and findings before posting. It is described in the next section.

**Inputs from the event.** App-check passes the PR title and head branch to the review step as environment variables (`PR_TITLE`, `HEAD_REF`), not interpolated into the script text. The review script uses them only to find a ticket identifier.

**Diff hygiene.** The implementation review builds the diff with `--no-textconv`, `--no-ext-diff`, `--text`, and `core.attributesFile=/dev/null`, so attributes in the PR cannot hide changes as binary. The diff is truncated at 150,000 characters and the prompt says so.

## Redaction in comments

Everything posted to a PR passes through `scripts/lib/github.mjs`:

- `redact()` replaces strings with the `sk-ant-` and `sk-lf-` prefixes, and the exact values of `ANTHROPIC_API_KEY`, `LANGFUSE_SECRET_KEY`, and `GITHUB_TOKEN` (when at least 8 characters long), with `[ukryty klucz]`. It is a best-effort guard for a model that copies a key into its answer.
- `safe()` calls `redact()`, then inserts a zero-width character after every `@` so mentions do not notify anyone, escapes `<` so HTML and markers cannot be injected, and turns newlines into spaces so a finding cannot break the Markdown layout.
- `report.mjs` applies `safe()` to lint messages and locations, the model summary, finding reasons, and eval case IDs, and truncates model quotes to 200 characters. `app-report.mjs` applies it to the review target, ticket, summary, and finding text.

The metrics files carry no finding text. The app-check metrics explicitly store only counts, costs, and verdicts, because findings may quote PR code. Skill-check metrics keep finding categories but not the finding bodies.

## The review agent is read-only and sees a copy

Every model call goes through `runClaude` in `scripts/lib/claude.mjs`, which runs `claude -p` with `--output-format stream-json`, `--setting-sources project`, and `--no-session-persistence`. It always passes `--disallowedTools Bash,WebFetch,WebSearch,NotebookEdit,Task,Agent`, so the agent has no shell, no network, and no sub-agents. The agent's tool allowlist is `Read`, `Grep`, and `Glob`. `Write` is not in that allowlist, and the prompt tells the reviewer not to write a file and to return only the schema-validated JSON result. The only edit-level deny rule in the sandbox is `Edit(.claude/**)`, so read-only behavior comes from the allowlist and the prompt, not from a general edit ban.

The two review scripts differ in how much isolation they add:

- **`agent-review.mjs`** (plan and implementation reviews) adds `--bare`, which skips hooks, plugins, MCP servers, and automatic `CLAUDE.md` loading. It copies the PR checkout into a fresh work directory with `cpSync`, excluding `.git`, `node_modules`, and symbolic links. It then deletes `.claude`, `.github`, and `.mcp.json` from that copy and writes its own `.claude/settings.json`. The agent therefore never sees the PR's git metadata, its Claude or GitHub configuration, or its MCP definitions. It copies rather than using `git archive` so that `export-ignore` in the PR's `.gitattributes` cannot hide files. Budget defaults to `REVIEW_BUDGET_USD` (0.5) and the timeout is 600 seconds.
- **`security-review.mjs`** (skill review) copies only the skill directory into its work directory, deletes any `.claude` folder inside the skill, and writes the same deny rules. It does not pass `--bare`. Budget defaults to 0.3 USD and the timeout is 180 seconds.

The deny rules come from `denyRules()` in `scripts/lib/sandbox.mjs`. They block reading `/proc`, `/sys`, and `/etc`; the home-directory credential and configuration locations (`~/.ssh`, `~/.aws`, `~/.config`, `~/.claude`, `~/.claude.json`, `~/.npmrc`, `~/.gitconfig`); any `.env` or `.env.*` file; and, in CI, the workspace, trusted, and PR checkout directories themselves. The model therefore reads only the copy it was given.

The review skill's instructions come from the trusted checkout. `skillPromptFile()` in `agent-review.mjs` reads `SKILL.md` from `plugins/rezerwo-skills/skills/<skill>` under the script's own root, appends `prompts/agent-review-ci.md`, and writes the result to a temporary file outside the work directory, passed with `--append-system-prompt-file`. The file is removed after the run. A PR cannot change the reviewer's instructions by editing a skill in its own tree.

## Secrets live in one step

Secrets are referenced only in the steps that need them:

- `ANTHROPIC_API_KEY` appears only in the model steps: the security step and the eval step of skill-check, and the plan-review and implementation-review steps of app-check. The security step carries a comment saying the key is only in that step, and the environment passed to the eval and review steps contains no other secret.
- `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `LANGFUSE_HOST` appear only in the metrics-upload steps and the closed-PR scorer in `langfuse-pr-closed.yml`. Without the two keys, `to-langfuse.mjs` does nothing and exits successfully. Any upload or scoring error is logged as a warning, so Langfuse can never fail a PR.
- `GITHUB_TOKEN` with `pull-requests: write` and `issues: write` is granted only to the report jobs, which post the comment and remove the `run-eval` label. Build, detect, lint, and gate jobs have read-only or empty permissions.

Pinned action SHAs and `persist-credentials: false` on every checkout mean the default token is not left in the git config for later steps to use.

## Rejection paths

### Fork PR without secrets: gate turns red

Each workflow decides "same repository" by comparing `github.event.pull_request.head.repo.full_name` with `github.repository`. The result is passed as `same_repo`.

```mermaid
flowchart TD
    A["PR opened or updated"] --> B{"Head repo is this repo?"}
    B -- yes --> C["Lint, security, eval and report run"]
    B -- no --> D["Detect and lint run, model steps skipped"]
    D --> E["Gate fails with message to open the PR from a branch in this repository"]
```

Caption: how a fork PR is handled in skill-check. App-check follows the same pattern: its build job runs without secrets, while plan and implementation review and the report are skipped.

Concretely:

- In skill-check, `security`, `eval`, and `report` require `same_repo == 'true'`. Because `eval` also depends on `security`, it is skipped too.
- `gate` fails with an error when `same_repo` is not `true` and the PR changes at least one skill. The message says the fork PR cannot pass the model security check and asks the author to open the PR from a branch in the repository, referring to `CONTRIBUTING.md`. A PR that changes no skills passes.
- The gate runs under `if: always()`. This matters because a skipped required check counts as green on GitHub, so `gate` must always produce a result.
- `scripts/report.mjs` has a `--fork` mode that would post the same explanation as a comment. No workflow in `.github` invokes it, so for fork PRs the explanation a contributor sees is the gate's error message in the checks.
- App-check's report job also requires `same_repo`, and `langfuse-pr-closed.yml` runs its scorer only when the head repository is this repository.

### Review error is treated as block

Errors never become a silent pass:

- `runClaude` kills the child process when the timeout expires. A run that produces no structured result becomes verdict `error` in `agent-review.mjs`, with the subtype recorded as the summary.
- `security-review.mjs` exits with code 1 when any skill has verdict `block` or `error`, so a skill that was not assessed is never let through.
- In skill-check, `gate` fails when the `lint` or `security` job result is not `success`, so a failing security step makes the required check red. `report.mjs` maps a security `error` to the same `block` gate verdict as a security `block`.

### Human-pasted marker does not take over the report

Report comments are located by an HTML marker, but `findComment()` in `scripts/lib/github.mjs` only accepts a comment whose author has `user.type === "Bot"` and whose body contains the marker. A human who pastes `<!-- skill-check-report -->` or `<!-- app-check-report -->` into a comment cannot make the bot overwrite that comment. The bot creates its own comment instead. The lookup scans up to 10 pages of 100 comments.

## Eval is opt-in and one-shot

Eval costs model budget, so skill-check runs it only when the PR carries the `run-eval` label (`run_eval` in `detect`). The eval job also needs a successful security job and `same_repo`. Each skill is evaluated in turn, and a failure in one skill only prints a warning. The budget defaults to `EVAL_BUDGET_USD` (2).

The label is single-use. The report job removes it with `gh api -X DELETE` after the run, and the step ignores failures. Removing a label does not trigger the workflow (the trigger list includes `labeled`, not `unlabeled`), so the label cannot restart a run by itself.

## Local guardrails for developers

The repository's own Claude Code settings protect local work and do not affect CI. The root `.claude/settings.json` denies reading `./app/.env`, `./app/.env.local`, `./app/prod.db`, and `./.env`, asks before `git push`, and registers a `PreToolUse` hook for `Bash` and `PowerShell`. `app/.claude/settings.json` has the same structure relative to the `app` directory. The hooks in `app/.claude/hooks` read the tool input and block a command that contains `--env prod` or `prod.db`, with exit code 2. The check is a substring match, so it covers those specific patterns and nothing more.

## Invariants and safe change rules

When changing a CI workflow or review script, keep these properties:

1. Scripts, prompts, and skill definitions are loaded from the base checkout. Never run a script or read a prompt from `pr/`.
2. Only read PR files as data. Keep the copy-into-sandbox step and its deny rules, and do not pass PR directories to a model with broader read access. Keep `.git`, `.claude`, `.github`, and `.mcp.json` out of the agent's copy.
3. Put a secret in the one step that uses it. Do not add `secrets.*` to a job that runs PR code, and do not add it to `env` at job level.
4. Keep `same_repo` gating on every job that uses a secret or writes to the PR, and keep the gate `if: always()`. Keep errors as non-success results so the gate stays red.
5. Do not add `Bash`, `Write`, or network tools to the review agent's allowlist. If a new capability is needed, add it in a trusted step outside the model, and keep the model's output as JSON that the report step validates.
6. Pass PR-controlled strings to scripts through `env`, and run them through `safe()` before they reach a comment.
7. Keep metrics free of finding text, because findings can quote PR code.
8. Keep report lookup bot-only, so a human-pasted marker cannot take over a report.

For the skill contract that lint and security review enforce, see [Skill contract](./skill-contract.md). For how the Claude Code CLI is invoked and configured, see [Claude Code CLI integration](../integrations/claude-code-cli.md).
