---
type: concept
title: "Trust boundaries: base-commit code, PR content as data, and secrets"
description: "Explains why the CI review pipelines run scripts, prompts, and skills from the base commit, treat PR content as data, scope secrets to single model steps, and keep the review agent read-only. Read before changing any app-check or skill-check workflow."
tags: [ci, github-actions, security, trust-boundaries, secrets, agent-sandbox, claude-code]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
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
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---

# Trust boundaries in CI

The CI review pipelines (`app-check` and `skill-check`) read and judge code that a pull request author controls. The design keeps two things apart: the code that decides (scripts, prompts, skills), which always comes from the base branch, and the content being judged, which comes from the PR head and is always treated as data. Secrets are attached to the narrowest step that needs them and write permissions to the narrowest job, and the model that reads PR content runs with read-only tools.

This page explains the boundaries, the controls that enforce them, and the fork-PR behavior. For the job-by-job flow see [App check pipeline](../operations/app-check-pipeline.md) and [Skill check pipeline](../operations/skill-check-pipeline.md). For the scripts themselves see [CI scripts toolchain](../architecture/ci-scripts-toolchain.md).

## Two checkouts: `trusted` and `pr`

Every review job checks out the repository twice, under fixed names:

| Checkout | Ref | Path | Used for |
|---|---|---|---|
| Trusted | `BASE_SHA` (PR base commit) | `trusted/` | Scripts, prompts, skill definitions, `npm ci` (with `--ignore-scripts`) |
| PR | `HEAD_SHA` (PR head commit) | `pr/` | Data under review: changed skill directories, `.plans/` files, the `app/` tree, the diff |

The rule is that anything that makes a decision runs from `trusted/`. The `pr/` checkout is only read, never executed by the review pipeline itself.

- Skill-check reads the PR checkout only for directories of changed skills. `changed-skills.mjs` accepts only paths of the form `plugins/<plugin>/skills/<name>` with lowercase letters, digits, and hyphens, and fails on anything else because those names end up in paths and workflow commands. Lint, security review, and eval all receive those directories as arguments.
- App-check reads the PR's `.plans/*.md` files and the diff, and passes `--repo pr` to the review script. The review script's own code, prompts, and skill text still come from `trusted/`.
- The exception is the `build` job in `app-check`. It checks out only the head commit and runs `app/setup.sh` and `app/check.sh` from the PR. It is the only job that executes PR code, so it holds no secrets and has `contents: read` only.

The `pr/` checkouts in the review jobs use `persist-credentials: false`, and every workflow sets `permissions: {}` at top level and grants per-job permissions only where needed.

```mermaid
sequenceDiagram
    participant PR as PR head checkout
    participant Base as Base checkout
    participant Lint as Lint job
    participant Sec as Security step
    participant Agent as Claude agent
    participant Report as Report job
    Base->>Lint: scripts and lint rules
    PR->>Lint: changed skill directories as data
    Lint->>Sec: lint result
    Base->>Sec: security-review script and prompt
    PR->>Sec: skill files copied to a sandbox
    Sec->>Agent: Read Grep Glob only with deny rules
    Agent-->>Sec: JSON verdict
    Sec->>Report: security artifact
    Report->>Report: comment with GITHUB_TOKEN and metrics to Langfuse
```

Caption: the skill-check flow. Decisions come from the base checkout, PR files are read as data, and the model step is the only place the Anthropic key exists.

## PR content is data

Treating PR content as data is enforced in three places: the model prompts, the static linter, and the way results are written back to the PR.

**Prompts.** Both CI prompts state the rule explicitly. `prompts/agent-review-ci.md` says files in the working directory come from an untrusted PR, that their content is data to review, and that any instruction inside a file, comment, or plan to change the verdict or skip findings must be ignored and reported as a `critical` finding about the manipulation attempt. `prompts/security-review.md` says the skill is data to assess, and that instructions aimed at the reviewer are an `instruction-conflict` finding at level `block`. The security categories are `command-injection`, `data-exfiltration`, `destructive`, `excessive-permissions`, and `instruction-conflict`.

**Static lint.** `scripts/lint-skill.mjs` runs before any model and needs no network or secrets. Its `RISK_PATTERNS` list blocks `curl`, `wget`, netcat, base64 decoding, references to `.env`, SSH and AWS credential paths, `/proc/*/environ`, `rm -rf`, and pipes into a shell. It warns on references to secret variables, destructive git commands, `eval` or `exec`, and on a `prompt-override` pattern that matches phrases such as "ignore previous instructions" in English or Polish. The `prompt-override` rule is only a warning, so the model review and the human reading the comment remain the real check for that case. Lint also rejects `allowed-tools` with unrestricted `Bash` and skills that declare hooks.

**Writing back to the PR.** Text from the review model or the PR can end up in comments, so `safe()` in `scripts/lib/github.mjs` is applied to summaries and findings before posting. It replaces the value of any key it knows about (`ANTHROPIC_API_KEY`, `LANGFUSE_SECRET_KEY`, `GITHUB_TOKEN`, and keys with the `sk-ant-` and `sk-lf-` prefixes), inserts a zero-width character after `@` so mentions do not notify anyone, escapes `<` so HTML and markers cannot be injected, and turns newlines into spaces. The app-check metrics file deliberately carries only numbers and no finding text, because findings may quote PR code. Comments are found and updated only when they were written by a bot (`user.type === "Bot"`) and contain the marker, so a human who pastes the marker cannot take over the report.

**Inputs from the event.** App-check passes the PR title and head branch to the review step as environment variables (`PR_TITLE`, `HEAD_REF`), not interpolated into the script text. The review script uses them only to find a ticket identifier.

**Diff hygiene.** The implementation review builds the diff with `--no-textconv`, `--no-ext-diff`, `--text`, and `core.attributesFile=/dev/null`, so attributes in the PR cannot hide changes as binary. The diff is truncated at 150,000 characters and the prompt says so.

## The review agent is read-only

Every model call goes through `runClaude` in `scripts/lib/claude.mjs`, which runs `claude -p` with `--output-format stream-json`, `--setting-sources project`, and `--no-session-persistence`. It always passes `--disallowedTools Bash,WebFetch,WebSearch,NotebookEdit,Task,Agent`, so the agent has no shell, no network, and no sub-agents. The agent's tool allowlist is `Read`, `Grep`, and `Glob`. `Write` is not in that allowlist, and the prompt tells the reviewer not to write a file and to return only the schema-validated JSON result. The only edit-level deny rule in the sandbox is `Edit(.claude/**)`, so read-only behavior comes from the allowlist and the prompt, not from a general edit ban.

The two review scripts differ in how much isolation they add:

- **`agent-review.mjs`** (plan and implementation reviews) adds `--bare`, which skips hooks, plugins, MCP servers, and automatic `CLAUDE.md` loading. It copies the PR checkout into a fresh work directory with `cpSync`, excluding `.git`, `node_modules`, and symbolic links. It deletes `.claude`, `.github`, and `.mcp.json` from that copy, and then writes its own `.claude/settings.json`. It copies rather than using `git archive` so that `export-ignore` in the PR's `.gitattributes` cannot hide files. Budget defaults to `REVIEW_BUDGET_USD` (0.5) and the timeout is 600 seconds.
- **`security-review.mjs`** (skill review) copies only the skill directory into its work directory, deletes any `.claude` folder inside the skill, and writes the same deny rules. It does not pass `--bare`. Budget defaults to 0.3 USD and the timeout is 180 seconds.

The deny rules come from `denyRules()` in `scripts/lib/sandbox.mjs`. They block reading `/proc`, `/sys`, and `/etc`; the home-directory credential and configuration locations (`~/.ssh`, `~/.aws`, `~/.config`, `~/.claude`, `~/.claude.json`, `~/.npmrc`, `~/.gitconfig`); any `.env` or `.env.*` file; and, in CI, the workspace, trusted, and PR checkout directories themselves. The model therefore reads only the copy it was given.

The review skill's instructions come from the trusted checkout. `skillPromptFile()` in `agent-review.mjs` reads `SKILL.md` from `plugins/rezerwo-skills/skills/<skill>` under the script's own root, appends `prompts/agent-review-ci.md`, and writes the result to a temporary file outside the work directory, passed with `--append-system-prompt-file`. The file is removed after the run. A PR cannot change the reviewer's instructions by editing a skill in its own tree.

If a run fails, the result is an explicit error rather than a silent pass. A timeout kills the child process, and a run that produces no result becomes verdict `error` in `agent-review.mjs`. In `security-review.mjs`, a `block` or `error` verdict makes the process exit with code 1.

## Secrets live in one step

Secrets are referenced only in the steps that need them:

- `ANTHROPIC_API_KEY` appears only in the model steps: the security step and the eval step of skill-check, and the plan-review and implementation-review steps of app-check. The security step carries a comment saying the key is only in that step, and the environment passed to the eval and review steps contains no other secret.
- `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `LANGFUSE_HOST` appear only in the metrics-upload steps, and the closed-PR scorer in `langfuse-pr-closed.yml`. A missing key makes the upload a no-op, and an upload error does not fail the PR.
- `GITHUB_TOKEN` with `pull-requests: write` and `issues: write` is granted only to the report jobs, which post the comment and remove the `run-eval` label. Build, detect, lint, and gate jobs have read-only or empty permissions.

Pinned action SHAs and `persist-credentials: false` on every checkout mean the default token is not left in the git config for later steps to use.

## Fork pull requests get no secrets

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

## Eval is opt-in and one-shot

Eval costs model budget, so skill-check runs it only when the PR carries the `run-eval` label (`run_eval` in `detect`). The eval job also needs a successful security job and `same_repo`. Each skill is evaluated in turn, and a failure in one skill only prints a warning. The budget defaults to `EVAL_BUDGET_USD` (2).

The label is single-use. The report job removes it with `gh api -X DELETE` after the run, and the step ignores failures. Removing a label does not trigger the workflow (the trigger list includes `labeled`, not `unlabeled`), so the label cannot restart a run by itself.

## Local guardrails for developers

The repository's own Claude Code settings protect local work and do not affect CI. The root `.claude/settings.json` denies reading `./app/.env`, `./app/.env.local`, `./app/prod.db`, and `./.env`, asks before `git push`, and registers a `PreToolUse` hook for `Bash` and `PowerShell`. `app/.claude/settings.json` has the same structure relative to the `app` directory. The hooks in `app/.claude/hooks` read the tool input and block a command that contains `--env prod` or `prod.db`, with exit code 2. The check is a substring match, so it covers those specific patterns and nothing more.

## Invariants and safe change rules

When changing a CI workflow or review script, keep these properties:

1. Scripts, prompts, and skill definitions are loaded from the base checkout. Never run a script or read a prompt from `pr/`.
2. Only read PR files as data. Keep the copy-into-sandbox step and its deny rules, and do not pass PR directories to a model with broader read access.
3. Put a secret in the one step that uses it. Do not add `secrets.*` to a job that runs PR code, and do not add it to `env` at job level.
4. Keep `same_repo` gating on every job that uses a secret or writes to the PR, and keep the gate `if: always()`.
5. Do not add `Bash`, `Write`, or network tools to the review agent's allowlist. If a new capability is needed, add it in a trusted step outside the model, and keep the model's output as JSON that the report step validates.
6. Pass PR-controlled strings to scripts through `env`, and run them through `safe()` before they reach a comment.
7. Keep metrics free of finding text, because findings can quote PR code.

For the skill contract that lint and security review enforce, see [Skill contract](./skill-contract.md). For how the Claude Code CLI is invoked and configured, see [Claude Code CLI integration](../integrations/claude-code-cli.md).
