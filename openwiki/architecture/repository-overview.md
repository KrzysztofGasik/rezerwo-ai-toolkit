---
type: architecture-overview
title: Repository Layout and Area Owners
description: Map of the rezerwo-skills repository (skills plugin, CI workflows and scripts, prompts and schemas, .plans artifacts, the app/ area, and the wiki), the approval rules per area, and where to look before changing each system.
tags: [repository, architecture, skills, ci, ownership, plans, prompts, schemas, code-owners]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-09160a15c85836458c6d2077
    resource: repo://.claude-plugin/marketplace.json
  - id: openwiki-source-1fe463fcf07912e5cdbb5a91
    resource: repo://.claude/settings.json
  - id: openwiki-source-1307a98427393d045f958ba3
    resource: repo://.github/CODEOWNERS
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-18652bc88a7327118ebe199f
    resource: repo://.github/workflows/langfuse-pr-closed.yml
  - id: openwiki-source-6d4b4e707b8d60b6ccfa3425
    resource: repo://.github/workflows/openwiki-update.yml
  - id: openwiki-source-6d3ac2bdfb0e76882a670989
    resource: repo://.github/workflows/openwiki.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-3179092312442aa243bfd17c
    resource: repo://.plans/.gitkeep
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-566e993351b4fc9de152907f
    resource: repo://app/AGENTS.md
  - id: openwiki-source-a36f0a781cd72dbf1ded296a
    resource: repo://app/README.md
  - id: openwiki-source-f317ee207e1653d2033c81a4
    resource: repo://CONTRIBUTING.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-ff0fc3c16fd4fc3132052fcb
    resource: repo://plugins/rezerwo-skills/.claude-plugin/plugin.json
  - id: openwiki-source-306a3ef85e8c3b370cab15b5
    resource: repo://plugins/rezerwo-skills/skills/rez-implementation-review/SKILL.md
  - id: openwiki-source-8d1e523f8de9268442c35740
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/SKILL.md
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-0b57bff0f6f791bc99537cdc
    resource: repo://prompts/judge.md
  - id: openwiki-source-f7ffb1e3ca59664feab330fc
    resource: repo://prompts/security-review.md
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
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
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-dbe2b6f2079c698a9f922357
    resource: repo://scripts/openwiki/langfuse-preload.mjs
  - id: openwiki-source-0cb0d19b03b774eb62ef10f7
    resource: repo://scripts/report.mjs
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-4ed0041efde0dbb9c8e4d560
    resource: repo://scripts/to-langfuse.mjs
  - id: openwiki-source-17d9a76366a5488b12305668
    resource: repo://test/ci-scripts.test.mjs
  - id: openwiki-source-eb634a8f92d7eeddb3b37838
    resource: repo://test/leak-probe.mjs
  - id: openwiki-source-6424660703e36ee75d6f59cc
    resource: repo://test/lint.test.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---

# Repository Layout and Area Owners

This repository is a workshop playground. It holds a shared set of Claude Code skills (the `rezerwo-skills` plugin), the CI that lints, security-reviews, and evaluates every skill, the scripts behind that CI, the prompts and JSON schemas those scripts use, a `.plans/` directory for ticket plans and reviews, and a practice application under `app/`. This page maps those areas, explains how they connect, and states who must approve a change to each one.

Scope: the skills, the CI workflows and `scripts/`, and the shape of the other areas. `app/` is covered only briefly here; see [Rezerwo App](../app/rezerwo-app.md) for it. `fixtures/`, `demo/`, `node_modules/`, and `test/` are outside the documented scope. `fixtures/` is input to the evals, and the rest is not part of the documented system.

## Area map

| Area | Path | What it is | Approval (CODEOWNERS) |
|---|---|---|---|
| Skills plugin | `plugins/rezerwo-skills/skills/` | Seven skills (four `rez-*` SDLC skills and three helpers), each with `SKILL.md` and `evals/cases.yaml` | Not listed in CODEOWNERS; merge gate applies |
| Plugin registration | `.claude-plugin/marketplace.json`, `plugins/rezerwo-skills/.claude-plugin/plugin.json`, `.claude/settings.json` | Marketplace and plugin manifests; project settings that enable the plugin | `.claude/` owned by `@matwiatrzyk @jploskonka` |
| CI workflows | `.github/workflows/` | `skill-check`, `app-check`, `langfuse-pr-closed`, `openwiki`, `openwiki-update` | `.github/` owned by `@matwiatrzyk @jploskonka` |
| Scripts | `scripts/` (Node 22 ESM) | Lint, security review, eval, agent review, reporting, Langfuse export, OpenWiki preload | `scripts/` owned by `@matwiatrzyk @jploskonka` |
| Prompts | `prompts/` | Instructions for the security reviewer, the judge, and the CI agent reviewer | `prompts/` owned by `@matwiatrzyk @jploskonka` |
| Schemas | `schemas/` | JSON schemas for model verdicts and the metrics artifact | `schemas/` owned by `@matwiatrzyk @jploskonka` |
| Plans | `.plans/` (repo root) | Ticket plans and reviews: `<TICKET>.md`, `<TICKET>-review.md`, `<TICKET>-impl-review.md` | Not listed in CODEOWNERS |
| Practice app | `app/` | Rezerwo application (API and web) used for implementation exercises; has its own `AGENTS.md` | `app/.claude/` owned by `@matwiatrzyk @jploskonka`; the rest not listed |
| Wiki | `openwiki/` | Generated OpenWiki pages and `INSTRUCTIONS.md` | Not listed; generated by CI |

The repository-level instructions in [AGENTS.md](../../AGENTS.md) and [CONTRIBUTING.md](../../CONTRIBUTING.md) describe the same layout and the team rules. Where this page and those files disagree, the files are authoritative.

## How the areas connect

```mermaid
flowchart TD
  PR["Pull request to main"] --> D["detect: changed skills"]
  D --> L["lint: contract and risk patterns"]
  D --> S["security: read-only model review"]
  S --> E["eval: before vs after, needs run-eval label"]
  L --> G["gate: required check"]
  S --> G
  E --> R["report: PR comment and metrics.json"]
  L --> R
  S --> R
  R --> LF["to-langfuse: trace"]
```

Caption: the `skill-check` pipeline for a PR that changes skills. The `app-check` pipeline is separate and triggers on `app/**` and `.plans/**` changes.

The skills are the content. The scripts, prompts, and schemas are the checking machinery. The workflows decide which checks run for a PR and which of them gate the merge. Every check takes the scripts, prompts, and skill definitions from the base commit, not from the PR, so a PR cannot change the checker that reviews it.

## Skills plugin

The plugin is registered in two places. [`marketplace.json`](../../.claude-plugin/marketplace.json) points its single plugin entry at `./plugins/rezerwo-skills`. Inside the repository, [`.claude/settings.json`](../../.claude/settings.json) declares a directory marketplace (`source: directory`, `path: "."`) and enables `rezerwo-skills@rezerwo-skills`. Outside this repository the plugin is installed through `/plugin marketplace add`, as described in the root README.

Each skill is a directory with `SKILL.md` and `evals/cases.yaml`. The skill contract is enforced by [`scripts/lint-skill.mjs`](../../scripts/lint-skill.mjs):

- `name` must equal the directory name and use lowercase letters, digits, and hyphens.
- `description` must be present and at most 1024 characters. The model chooses a skill from this field alone.
- `SKILL.md` is limited to 500 lines.
- `allowed-tools` may not contain unrestricted `Bash` or `Bash(*)`.
- A skill may not declare hooks, contain a `.claude/` directory, contain scripts or executable files, or use symlinks.
- `evals/cases.yaml` must hold two or three cases, each with `id`, `fixture`, `prompt`, and a non-empty `rubric`.

The skills form an SDLC flow for a ticket: `rez-plan` writes `.plans/<TICKET>.md`, `rez-plan-review` reviews it, `rez-implement` produces the code and tests, and `rez-implementation-review` reviews the diff. Three helper skills stand alone: `pr-description`, `tests-from-criteria`, and `decision-record`. The per-skill catalog is in [Skill Catalog](../skills/skill-catalog.md).

## CI workflows

All five workflows are in `.github/workflows/`. The jobs pin `actions/checkout` and the other actions to commit SHAs, and most workflows set `permissions: {}` at the top level (`openwiki-update` grants `contents` and `pull-requests` write access instead). Node 22 is used throughout. The CLI `@anthropic-ai/claude-code` is pinned to `2.1.340` where a model is called.

**`skill-check`** runs on every PR to `main` with no path filter, so a PR with no skill changes still gets a green `gate`. The jobs are:

- `detect` checks out the PR head and the base, then runs `scripts/changed-skills.mjs` to list changed skill directories. It rejects any path whose name contains characters outside lowercase letters, digits, and hyphens. It also records whether the PR comes from the same repository and whether the `run-eval` label is set.
- `lint` runs `lint-skill.mjs` on the PR's skill directories, using the base's script.
- `security` runs only for same-repo PRs. It installs the base dependencies and Claude Code, then runs `security-review.mjs`. The API key is set only in this step.
- `eval` runs only with the `run-eval` label and a same-repo PR. For each changed skill it runs `run-eval.mjs` with the base copy as the baseline when one exists, or without a skill when the skill is new. A failing eval only emits a warning.
- `report` posts or updates a single PR comment, uploads `metrics.json`, sends metrics to Langfuse, and removes the `run-eval` label.
- `gate` is the only check that must pass. It fails if detection fails, if a PR that changes skills comes from a fork, or if lint or security did not succeed. Eval results do not affect `gate`.

**`app-check`** triggers only on `app/**` and `.plans/**` changes. `build` runs `app/setup.sh all` and `app/check.sh all` on Linux with .NET 10 and Node 22. `plan-review` runs for changed `.plans/<ID>.md` files, and `impl-review` runs for same-repo PRs that touch `app/`. Both review jobs call `scripts/agent-review.mjs`, and `app-report.mjs` builds the comment. A PR that changes only `scripts/` or `prompts/` does not trigger `app-check`, even though `skill-check` still runs on it.

**`langfuse-pr-closed`** runs when a PR to `main` is closed. It checks out the base SHA and calls `to-langfuse.mjs --pr-closed`, which writes a `merged` score (1 or 0) onto the traces of that PR's `skill-check` and `app-check` runs. Fork PRs are skipped.

**`openwiki`** runs on pushes to `main` that touch `plugins/**`, `app/**`, `openwiki/INSTRUCTIONS.md`, or `scripts/openwiki/**`, and on manual dispatch. It runs OpenWiki in `update` mode, or `init` mode when the wiki has no `index.md` yet or when `init` is chosen manually. On `main` it commits the wiki with the message `docs: deploy OpenWiki [skip ci]` and publishes an exported visualizer to GitHub Pages. Runs are queued, not cancelled, so a long generation is not lost.

**`openwiki-update`** runs daily at 08:00 UTC and on manual dispatch. It runs `openwiki code --update --print`, then opens a pull request on the `openwiki/update` branch with the wiki and the workflow file. If OpenWiki fails, the pull request still keeps the pages that completed, and the job then fails.

## Scripts

`scripts/` contains Node 22 ESM programs. The only declared dependency is `yaml` (see [`package.json`](../../package.json)). Scripts are grouped by role:

- Skill checks: `lint-skill.mjs` (static contract and risk patterns, no network) and `security-review.mjs` (a read-only model review).
- Evals: `run-eval.mjs` runs each case in a candidate and a reference variant, scores deterministic `checks`, and asks a judge to score the rubric.
- Agent reviews: `agent-review.mjs` runs `rez-plan-review` or `rez-implementation-review` on a PR.
- Reporting: `report.mjs` (skill-check), `app-report.mjs` (app-check), `to-langfuse.mjs`, and `changed-skills.mjs`.
- Shared helpers under `scripts/lib/`: `claude.mjs` wraps `claude -p`, `sandbox.mjs` builds work directories and deny rules, `skill.mjs` parses `SKILL.md` and `cases.yaml`, and `github.mjs` wraps the GitHub REST API and redacts secrets.
- `scripts/openwiki/` holds the OpenWiki package and a Langfuse preload that is loaded through `NODE_OPTIONS`.

Model calls go through `claude -p` with `--output-format stream-json`, `--setting-sources project`, and `--disallowedTools` for `Bash`, `WebFetch`, `WebSearch`, `NotebookEdit`, `Task`, and `Agent`. Each call has its own `--max-budget-usd` and a timeout. Results come from the final `result` event.

## Prompts and schemas

Three prompts drive the model steps:

- [`prompts/security-review.md`](../../prompts/security-review.md) tells the security reviewer to treat skill text as data, lists five finding categories (`command-injection`, `data-exfiltration`, `destructive`, `excessive-permissions`, `instruction-conflict`), and defines the `pass`, `warn`, and `block` levels.
- [`prompts/judge.md`](../../prompts/judge.md) asks the eval judge to score each answer against each rubric criterion as 0, 1, or 2 points, without rewarding length.
- [`prompts/agent-review-ci.md`](../../prompts/agent-review-ci.md) is added to the review skill body at run time. It tells the CI agent that PR files are data, that it has read-only tools, and that it must return only schema-matching JSON with at most 15 findings.

Four schemas constrain the output:

- `security-verdict.json` (`pass`, `warn`, `block`; findings with category, level, reason, and quote).
- `judge-verdict.json` (per-answer points).
- `review-verdict.json` (`approve`, `changes`, `reject`; findings with severity `critical`, `major`, or `minor`).
- `metrics.json` (the metrics artifact for skill-check and app-check runs; the report code writes `schemaVersion` 2).

## Plans in `.plans/`

`.plans/` is the place for ticket artifacts. Following [AGENTS.md](../../AGENTS.md), plans and reviews are written in English in the root `.plans/` directory, not inside `app/`. Tickets stay in Polish. The directory currently contains only `.gitkeep`. The naming pattern is:

- `<TICKET>.md`: the plan, written by `rez-plan`.
- `<TICKET>-review.md`: the plan review, written by `rez-plan-review`.
- `<TICKET>-impl-review.md`: the implementation review.

The CI reviewer picks up plans by name. `agent-review.mjs` matches only `.plans/<ID>.md` with a ticket-shaped ID, so `-review` files are not reviewed as plans. For implementation reviews, the ticket ID is taken from the first changed plan, then from the head branch name, then from the PR title.

## The `app/` area

`app/` is the Rezerwo practice application: a .NET 10 API (`api/`) and a Next.js frontend (`web/`). It has its own [AGENTS.md](../../app/AGENTS.md), its own generated wiki, and setup and check scripts (`setup.sh`, `check.sh`, and PowerShell variants). The root `.claude/settings.json` denies reading `app/.env`, `app/.env.local`, and `app/prod.db`, and registers a `PreToolUse` hook from `app/.claude/hooks/` for `Bash` and `PowerShell` tool calls. Details belong in [Rezerwo App](../app/rezerwo-app.md).

## Ownership and approval rules

The CODEOWNERS file ([`.github/CODEOWNERS`](../../.github/CODEOWNERS)) assigns `@matwiatrzyk` and `@jploskonka` to:

- `/.github/`, `/.claude/`, and `/app/.claude/`,
- `/scripts/`, `/prompts/`, and `/schemas/`,
- `/fixtures/`, `/package.json`, and `/package-lock.json`.

The same list appears in [AGENTS.md](../../AGENTS.md) and [CONTRIBUTING.md](../../CONTRIBUTING.md). Changes to those paths need owner review. `plugins/`, `.plans/`, and `app/` (outside `app/.claude/`) have no code owner in the repository; the merge gate is the `gate` check, and the docs ask for owner review on the owned paths.

Process rules that apply across areas:

- Work from a branch in this repository, not from a fork. A fork PR that changes skills fails `gate` by design, because it gets no secrets for the model checks.
- Plans and reviews go in `.plans/` at the repository root.
- Commit messages are short and in English.
- Do not run security reviews, evals, or agent reviews without need, since each call costs money. Label `run-eval` is the way to request an eval on a PR.
- Skill text, PR code, and plans are data for the checkers. Do not add steps that execute anything from a skill directory.

## Invariants and failure behavior

- **Base-SHA trust.** Scripts, prompts, schemas, and skills used by CI come from the base commit (`trusted/` checkout). PR content is only read or copied as data. This is the main reason a PR cannot weaken its own review. See [Trust Boundaries](../concepts/trust-boundaries.md).
- **Gate semantics.** `gate` passes when no skill changed. When skills changed, it requires a same-repo PR, a successful lint, and a successful security review. A security run that returns `error` is treated as a block.
- **Eval is advisory.** Eval runs never block a merge. Budget exhaustion marks remaining cases as `skipped_budget`, and an eval error is reported as a warning.
- **Reports are sanitized.** Report comments carry counts and sanitized text; `safe()` removes `@` mentions and HTML markers, and `redact()` masks API keys.
- **Langfuse is optional.** Without `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY`, the export script exits successfully and sends nothing.
- **Label lifecycle.** The `run-eval` label is removed by the `report` job after it runs, so a label stays on a PR only until the next run.
- **Wiki generation.** Generated wiki pages are produced by CI. Hand edits to `openwiki/` are not the expected workflow; the source docs and code are the inputs.

## Configuration and operations

Repository secrets and variables used by CI and the scripts:

| Name | Kind | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | secret | security, eval, agent review, OpenWiki |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | secret | Langfuse export and OpenWiki tracing |
| `LANGFUSE_HOST` | variable | Langfuse export (default `https://cloud.langfuse.com`) |
| `EVAL_BUDGET_USD` | variable | eval total budget (default 2) |
| `REVIEW_BUDGET_USD` | variable | agent review budget (default 0.5) |
| `OPENWIKI_MODEL_ID` | variable | OpenWiki model (default `claude-haiku-5-5`) |
| `OPENWIKI_LANGSMITH_API_KEY` | secret | LangSmith connector in `openwiki-update` |

Per-call defaults in the scripts are: security review 0.3 USD, eval case 0.5 USD, judge 0.2 USD per call, and agent review 0.5 USD. The eval model is `claude-sonnet-5-5` and the judge model is `claude-haiku-5-5`, both overridable through environment variables.

Local commands, from [README.md](../../README.md) and `package.json`:

- `npm run lint` runs lint over all skills, without network access.
- `npm test` runs `node --test test/*.test.mjs`, which does not call a model.
- `npm run test:leak` runs `test/leak-probe.mjs`. It calls a model, so it is not part of `npm test`, and it checks that an eval run cannot read files outside its fixture copy.

Focused tests that matter for the scripts are in `test/lint.test.mjs` (skill contract, risk patterns, and `changed-skills`) and `test/ci-scripts.test.mjs` (`app-report`, `to-langfuse`, `agent-review` workspace isolation, `run-eval` before and after mode, and symlink blocking). Run `npm test` after any change to `scripts/` or to skill contract rules.

Root `.claude/settings.json` also sets local guardrails for agents working in this repository: `Bash(dotnet test *)` is allowed, `git push` asks for confirmation, and reads of `.env`, `app/.env`, `app/.env.local`, and `app/prod.db` are denied. The same settings file wires the `app/.claude/hooks/` scripts as `PreToolUse` hooks for `Bash` and `PowerShell`.

## Related pages

- [Quickstart](../quickstart.md) for the first steps in the repository.
- [CI and Scripts Toolchain](ci-scripts-toolchain.md) for the detailed behavior of the workflows and scripts.
- [Trust Boundaries](../concepts/trust-boundaries.md) for the security model behind base-SHA checkouts and sandboxed agents.
- [Skill Catalog](../skills/skill-catalog.md) for the skills and their inputs and outputs.
- [Rezerwo App](../app/rezerwo-app.md) for the practice application.
