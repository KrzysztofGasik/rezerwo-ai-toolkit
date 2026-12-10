---
type: guide
title: Quickstart and documentation map
description: Entry point to the rezerwo-skills wiki. Explains what the repository contains (Claude Code skills, CI checks, scripts, the .plans/ hand-off files and the app/ practice application), maps each task to the wiki page that covers it, gives a reading order, and lists the local commands to run.
tags: [quickstart, overview, navigation, skills, ci, local-development]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T05:46:43.480Z
sources:
  - id: openwiki-source-09160a15c85836458c6d2077
    resource: repo://.claude-plugin/marketplace.json
  - id: openwiki-source-1fe463fcf07912e5cdbb5a91
    resource: repo://.claude/settings.json
  - id: openwiki-source-cb46ab4a7a2273b5647010de
    resource: repo://.github/workflows/app-build.yml
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-6d3ac2bdfb0e76882a670989
    resource: repo://.github/workflows/openwiki.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-d001a6b6f0e8977a90a49745
    resource: repo://.github/workflows/toolkit-check.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-ff0fc3c16fd4fc3132052fcb
    resource: repo://plugins/rezerwo-skills/.claude-plugin/plugin.json
  - id: openwiki-source-8cbc6486def5f17683dd4b5f
    resource: repo://plugins/rezerwo-skills/skills/decision-record/SKILL.md
  - id: openwiki-source-865aac334dc4aa6cf6d70eb0
    resource: repo://plugins/rezerwo-skills/skills/rez-delivery/SKILL.md
  - id: openwiki-source-8d1e523f8de9268442c35740
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/SKILL.md
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-ba7e5d3d8f71732d28f83746
    resource: repo://scripts/changed-skills.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-eb634a8f92d7eeddb3b37838
    resource: repo://test/leak-probe.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T05:46:43.480Z" }
---

# Quickstart and documentation map

This page is the entry point to the wiki for the `rezerwo-skills` repository. Read it first, then use the task table below to find the page for your task. Every link goes to a page or to a repository file; the generated `index.md` pages are not used as link targets.

## What this repository is

`rezerwo-skills` is a shared set of AI agent skills for the Rezerwo project, together with CI that checks the quality, security, and cost of those skills. It is also a workshop repository: it shows how a team maintains a skill set that many people edit, and how those skills support the flow from a ticket to a pull request.

The repository has four main systems:

| System | Location | What it is |
|---|---|---|
| Skills | [`plugins/rezerwo-skills/skills/`](../plugins/rezerwo-skills/skills/) | Eight skills in the `rezerwo-skills` plugin: `rez-delivery` (orchestrator for a whole ticket), `rez-plan`, `rez-plan-review`, `rez-implement`, `rez-implementation-review`, `pr-description`, `tests-from-criteria`, and `decision-record`. |
| CI and scripts | [`.github/workflows/`](../.github/workflows/) and [`scripts/`](../scripts/) | Lint, security review, evals, agent review, reports, Langfuse export, and OpenWiki generation. Prompts and JSON schemas for model steps live in `prompts/` and `schemas/`. |
| Plans | `.plans/` | Hand-off files for each ticket, written in English: `<TICKET>.md` (plan), `<TICKET>-review.md` (plan review), and `<TICKET>-impl-review.md` (implementation review). See [Plan and hand-off artifacts](concepts/plans-and-handoff-artifacts.md). |
| Practice application | [`app/`](../app/) | Rezerwo, a room booking application (.NET 10 API and Next.js frontend). It is used for implementation exercises. It has its own generated wiki in `app/openwiki/`. See [Rezerwo application](app/rezerwo-app.md). |

For the full layout and the owner of each area, see [Repository overview](architecture/repository-overview.md).

## Two entry points

The repository is used in two ways. Both read the same skill files.

1. **Claude Code plugin.** [`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json) publishes the plugin from `./plugins/rezerwo-skills`. The root [`.claude/settings.json`](../.claude/settings.json) enables `rezerwo-skills@rezerwo-skills` in this repository. Developers run `claude` in the repository root and use the `rez-*` skills, or `rez-delivery` to take a whole ticket through the flow. The skill list is in [Skill catalog](skills/skill-catalog.md); the orchestrator is described in [rez-delivery](skills/rez-delivery.md).
2. **CI.** Workflows in [`.github/workflows/`](../.github/workflows/) run on pull requests to `main` and on pushes to `main`:
   - `skill-check` runs on pull requests to `main`. Its jobs run `detect`, then `lint`, then `security` (model), then `eval` (model, once per changed skill), then `report`, and `gate`. The `eval` job is not gated by a label. `gate` fails only when `detect`, `lint`, or `security` did not succeed, and it is the only required check. See [Skill-check pipeline](operations/skill-check-pipeline.md).
   - `app-check` runs when a pull request changes `app/**` or `.plans/**`. Its `detect` job sets two flags: `app` (a file under `app/` changed, which triggers the implementation review) and `plans` (a top-level `.plans/*.md` changed, which triggers the plan review). It reads the result of the `app-build` workflow and posts one report comment. See [App-check pipeline](operations/app-check-pipeline.md).
   - `app-build` runs on pull requests that change `app/**`. It runs `app/setup.sh all` and `app/check.sh all` on Linux, without secrets, and it is the only workflow that builds pull request application code. See [App-check pipeline](operations/app-check-pipeline.md).
   - `toolkit-check` runs `npm run lint` and `npm test` on pull requests that change `.github/workflows/**`, `scripts/**`, `test/**`, or `package*.json`. It makes no model calls. See [Local verification](operations/local-verification.md).
   - `openwiki` (`.github/workflows/openwiki.yml`) is the only OpenWiki workflow. It runs on every push to `main` (it has no path filter) and on manual dispatch. A push that changes any path outside `openwiki/`, or `openwiki/INSTRUCTIONS.md`, regenerates the wiki. The generator runs in `update` mode, or in `init` mode when `openwiki/index.md` is missing or `init` is chosen by hand. Generation does not commit to `main`: it opens or updates a pull request from the branch `openwiki/update` into `main`, and closes that pull request when the wiki has no changes. A push that changes files under `openwiki/` also redeploys GitHub Pages from `main`. There is no scheduled run. See [OpenWiki generation](operations/openwiki-generation.md).
   - `langfuse-pr-closed` adds the `merged` score to the Langfuse traces of a closed pull request. See [Langfuse tracing](integrations/langfuse-tracing.md).

CI takes the scripts, prompts, and skills from the base commit of the pull request, not from the pull request itself. The pull request is checked out only as data. See [Trust boundaries](concepts/trust-boundaries.md).

## Generated wiki pages are not edited by hand

The `openwiki/` directory is generated by the OpenWiki workflow. Do not edit generated pages by hand. Change the source files, docs, or `openwiki/INSTRUCTIONS.md` instead, and let the workflow regenerate the wiki. The rules are in [`AGENTS.md`](../AGENTS.md) and [OpenWiki generation](operations/openwiki-generation.md).

## Task-to-page map

Use this table to choose the next page. Each task names one wiki page and its path.

| Task | Read |
|---|---|
| Take one ticket through the whole flow (plan, review, stop for approval, implementation, review, PR description) | [rez-delivery](skills/rez-delivery.md) (`skills/rez-delivery.md`) |
| Go from a ticket to a pull request step by step with the `rez-*` skills | [Ticket to pull request](workflows/ticket-to-pr.md) (`workflows/ticket-to-pr.md`) |
| Change a skill (edit `SKILL.md` or `evals/cases.yaml`, run lint, open a PR, read the eval report) | [Change a skill](workflows/change-a-skill.md) (`workflows/change-a-skill.md`) |
| Change CI workflows, `scripts/`, `prompts/`, or `schemas/` safely (owner review, trusted base, local tests, when not to run paid checks) | [Change CI and scripts](workflows/change-ci-and-scripts.md) (`workflows/change-ci-and-scripts.md`) |
| Understand what a skill must contain to pass lint and eval | [Skill contract](concepts/skill-contract.md) (`concepts/skill-contract.md`) |
| Find out what each of the eight skills does, its inputs, outputs, and tools | [Skill catalog](skills/skill-catalog.md) (`skills/skill-catalog.md`) |
| Read the planning and implementation skills in detail | [Planning and review skills](skills/planning-and-review-skills.md) (`skills/planning-and-review-skills.md`) |
| Read the helper skills (`pr-description`, `tests-from-criteria`, `decision-record`) | [Helper skills](skills/helper-skills.md) (`skills/helper-skills.md`) |
| Understand what the files in `.plans/` contain, who writes and reads them, and how CI uses them | [Plan and hand-off artifacts](concepts/plans-and-handoff-artifacts.md) (`concepts/plans-and-handoff-artifacts.md`) |
| Understand the `skill-check` workflow and its gate | [Skill-check pipeline](operations/skill-check-pipeline.md) (`operations/skill-check-pipeline.md`) |
| Understand the `app-check` and `app-build` workflows, plan review, and implementation review | [App-check pipeline](operations/app-check-pipeline.md) (`operations/app-check-pipeline.md`) |
| Work on the Rezerwo application in `app/` | [Rezerwo application](app/rezerwo-app.md) (`app/rezerwo-app.md`) |
| Understand how the eval compares versions, runs checks, and uses a judge | [Eval harness](architecture/eval-harness.md) (`architecture/eval-harness.md`) |
| Understand verdicts, severity levels, and `metrics.json` | [Verdicts and metrics](concepts/verdicts-and-metrics.md) (`concepts/verdicts-and-metrics.md`) |
| Understand a CI script (`scripts/`, `scripts/lib/`) before changing it | [CI scripts toolchain](architecture/ci-scripts-toolchain.md) (`architecture/ci-scripts-toolchain.md`) |
| Understand how scripts call `claude -p` | [Claude Code CLI integration](integrations/claude-code-cli.md) (`integrations/claude-code-cli.md`) |
| Understand GitHub checkouts, artifacts, labels, and comments | [GitHub Actions and comments](integrations/github-actions-and-comments.md) (`integrations/github-actions-and-comments.md`) |
| Understand Langfuse traces and the `merged` score | [Langfuse tracing](integrations/langfuse-tracing.md) (`integrations/langfuse-tracing.md`) |
| Check budgets, timeouts, models, and size limits (costs) | [Costs and limits](operations/cost-and-limits.md) (`operations/cost-and-limits.md`) |
| Check security rules, secrets, and the trust model for CI and PRs | [Trust boundaries](concepts/trust-boundaries.md) (`concepts/trust-boundaries.md`) |
| Run checks on your machine, and know which ones cost money | [Local verification](operations/local-verification.md) (`operations/local-verification.md`) |
| Understand how the wiki is generated, refreshed, and deployed | [OpenWiki generation](operations/openwiki-generation.md) (`operations/openwiki-generation.md`) |
| Understand the overall layout and owners of each area | [Repository overview](architecture/repository-overview.md) (`architecture/repository-overview.md`) |

## Suggested reading order

1. This page, for the map of systems and workflows.
2. [Repository overview](architecture/repository-overview.md), for the layout and owners of each area.
3. [Skill catalog](skills/skill-catalog.md) and [Skill contract](concepts/skill-contract.md), if you work on skills.
4. [Trust boundaries](concepts/trust-boundaries.md), before you touch any workflow or script.
5. [Skill-check pipeline](operations/skill-check-pipeline.md) or [App-check pipeline](operations/app-check-pipeline.md), for the CI path your change triggers.
6. [Local verification](operations/local-verification.md) and [Costs and limits](operations/cost-and-limits.md), before you run a paid check.
7. The task page from the table above (for example [Change a skill](workflows/change-a-skill.md) or [Change CI and scripts](workflows/change-ci-and-scripts.md)).

## Local commands

Requirements: Node.js 22 or later (`engines` in [`package.json`](../package.json)). Install dependencies once, then run the checks:

```bash
npm ci            # install script dependencies (the only dependency is yaml)
npm run lint      # lint all skills; static checks only, no network, no model
npm test          # script tests; no model, no cost
npm run test:leak # eval isolation probe; runs a model and costs money (about USD 0.2)
```

`npm run lint` runs [`scripts/lint-skill.mjs`](../scripts/lint-skill.mjs) on the skills in `plugins/rezerwo-skills/skills/`. `npm test` is also run by the `toolkit-check` workflow. `npm run test:leak` runs an eval isolation probe ([`test/leak-probe.mjs`](../test/leak-probe.mjs)) that is not part of `npm test`.

Some checks call a model and need Claude Code or `ANTHROPIC_API_KEY`. These are the security review, the eval, and the agent review. Each one has a budget, and each costs money, so run them only when needed. Commands, costs, and environment requirements are in [Local verification](operations/local-verification.md). Budget variables are listed in [Costs and limits](operations/cost-and-limits.md).

For the practice application, run `cd app && ./setup.sh all` and then `./check.sh all` (on Windows, use the `.ps1` scripts). See [`app/README.md`](../app/README.md) and [Rezerwo application](app/rezerwo-app.md).
