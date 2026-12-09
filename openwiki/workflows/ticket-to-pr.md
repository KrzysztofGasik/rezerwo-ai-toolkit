---
type: workflow
title: From ticket to pull request
description: Step-by-step workflow for taking a Rezerwo ticket (for example REZ-101) to a pull request with the rez-* skills and the app-check CI job - plan, plan review, implementation, implementation review, PR description, and the automated checks that run on the PR.
tags: [workflow, ticket, pull-request, planning, code-review, skills, app-check, rezerwo]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-566e993351b4fc9de152907f
    resource: repo://app/AGENTS.md
  - id: openwiki-source-eee47cdf9bce3fa9e032215a
    resource: repo://app/check.sh
  - id: openwiki-source-2283ee02a968fecedf8ca3cf
    resource: repo://app/setup.sh
  - id: openwiki-source-f99e676a5ff30c409d787cc6
    resource: repo://app/tickets/REZ-101.md
  - id: openwiki-source-d1c4b6ce804ad3297f49c1aa
    resource: repo://plugins/rezerwo-skills/skills/pr-description/SKILL.md
  - id: openwiki-source-a9cc89c263bc6f8ddfcea560
    resource: repo://plugins/rezerwo-skills/skills/rez-implement/SKILL.md
  - id: openwiki-source-306a3ef85e8c3b370cab15b5
    resource: repo://plugins/rezerwo-skills/skills/rez-implementation-review/SKILL.md
  - id: openwiki-source-15224bd5803b0b73d3002f88
    resource: repo://plugins/rezerwo-skills/skills/rez-plan-review/SKILL.md
  - id: openwiki-source-8d1e523f8de9268442c35740
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/SKILL.md
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-42e6e72db2edf0e7ba9927f2
    resource: repo://scripts/app-report.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---

# From ticket to pull request

This page describes the workflow a team member or a workshop student follows to move a ticket from `app/tickets/` to an open pull request. The workflow uses five skills from the `rezerwo-skills` plugin in a fixed order, keeps the plan and both reviews as files in `.plans/`, and ends with the `app-check` GitHub Actions workflow reviewing the pull request. The skills themselves are described in [Planning and review skills](../skills/planning-and-review-skills.md) and [Helper skills](../skills/helper-skills.md) when those pages are available; this page focuses on the order of steps, the artifacts they leave behind, and where the automated checks fit.

The workshop ticket is `app/tickets/REZ-101.md`: the API should return, for each room, the number of reservations in the current week. Cancelled reservations are not counted, and a room with no reservations stays in the list with the value `0`. The ticket asks for tests and explicitly excludes the office manager panel, charts, export, and other weeks.

## Overview

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant TK as Ticket REZ-101
    participant RP as rez-plan
    participant PL as .plans folder
    participant PRV as rez-plan-review
    participant RI as rez-implement
    participant CT as Code and tests
    participant IR as rez-implementation-review
    participant PD as pr-description
    participant PRX as Pull request
    participant AC as app-check
    Dev->>RP: run rez-plan for REZ-101
    RP->>TK: read whole ticket and AGENTS.md
    RP->>CT: read files the change touches
    RP->>PL: write REZ-101.md plan
    Dev->>PRV: run rez-plan-review
    PRV->>PL: read plan
    PRV->>TK: check acceptance criteria
    PRV->>PL: write REZ-101-review.md with verdict
    alt verdict is changes needed
        Dev->>RP: fix plan and rerun review
    else verdict is ready
        Dev->>RI: run rez-implement
    end
    RI->>PL: read plan steps in order
    RI->>CT: edit files and write planned tests
    Dev->>IR: run rez-implementation-review
    IR->>CT: read diff against main
    IR->>PL: write REZ-101-impl-review.md
    Dev->>PD: ask for PR description
    PD->>CT: read git diff main...HEAD
    PD-->>Dev: title and four sections
    Dev->>PRX: open pull request with .plans files
    PRX->>AC: pull_request event for app or .plans changes
    AC->>CT: build and test app
    AC->>PL: agent plan review
    AC->>CT: agent implementation review of the PR diff
    AC-->>PRX: one report comment with verdicts and cost
```

Caption: the developer drives five local steps (plan, plan review, implement, implementation review, PR description) and the pull request then triggers `app-check`, which repeats build and both reviews in CI. The loop back to planning happens only when the local plan review returns "changes needed".

## Step 1: Plan the ticket (`rez-plan`)

Start in the repository root and run `claude` there, then ask for a plan, for example "zaplanuj ticket REZ-101" or "plan REZ-101". The skill is described in [`rez-plan/SKILL.md`](../../plugins/rezerwo-skills/skills/rez-plan/SKILL.md).

The skill finds the ticket with a Glob for `**/<ID>.md`, reads the whole ticket, reads `AGENTS.md` or `README.md` of the touched directory, and reads every code location it names before putting it in the plan. It writes `.plans/<ID>.md` in English, with these sections in this order: `Scope`, `Files to change`, `Steps`, `Tests`, and `Risks`. The plan is limited to at most 10 steps, each of which is a check-able change that leaves the code building, and it names real files and functions. An existing plan file is overwritten.

For REZ-101 a good plan names the API endpoint that lists rooms, the reservation query that the count depends on, the cancelled-status filter, and tests for the three rules in the ticket: counting the current week, excluding cancelled reservations, and returning `0` for empty rooms. The exact file names must come from reading the code, not from this page.

## Step 2: Review the plan (`rez-plan-review`)

Run `rez-plan-review` on the same ticket. The skill reads `.plans/<ID>.md`, reads the ticket outside `.plans/`, checks in the code that the named files and functions exist, and walks a checklist: all sections present, sensible step order, scope matching the ticket, every acceptance criterion mapped to at least one step and one test, tests present, and risks listed. Findings carry one of three severities: `critical` (wrong behavior or cannot be carried out), `major` (must be fixed before implementation), and `minor` (does not block).

The result is saved to `.plans/<ID>-review.md` with a `Verdict: ready | changes needed` line. The verdict is `changes needed` when there is at least one `critical` or `major` finding. This is the only point in the local flow where the workflow forces a return to planning: fix `.plans/<ID>.md`, then review again. A plan that is `ready` (or has only `minor` findings) may move on to implementation.

## Step 3: Implement the plan (`rez-implement`)

Run `rez-implement` with the plan. The skill reads `.plans/<ID>.md`, reads the ticket, reads `AGENTS.md` in the directory it works in (for `app/` changes that is `app/AGENTS.md`, which requires reading the domain rules and running `setup.sh` and `check.sh` when tools are available), and then carries out the steps in order. It reads each file before changing it and writes the tests listed in the plan's `Tests` section in the style of the existing tests.

The skill has three hard rules: change only the files the plan needs, do not change existing tests unless the plan requires it, and do not add dependencies. Its allowed tools include `Bash(dotnet test:*)` and `Bash(npm test:*)`, so tests can be run during implementation. At the end it lists the changed files with one sentence each. The source of this behavior is [`rez-implement/SKILL.md`](../../plugins/rezerwo-skills/skills/rez-implement/SKILL.md).

Run the narrowest check that proves the change first (for the API, `dotnet test` on the relevant project). Before opening the pull request, run the same checks as CI, described in Step 6.

## Step 4: Review the implementation (`rez-implementation-review`)

Run `rez-implementation-review` after the code is committed on the feature branch. The skill takes the diff from a file if one is named (for example `changes.diff`), or asks for the output of `git diff main...HEAD`. It also reads `.plans/<ID>.md` and the ticket. It looks at readability, duplication, consistency with the surrounding code, whether comments explain "why", whether tests exist, and error handling.

The output is `.plans/<ID>-impl-review.md` with a verdict of `approve`, `changes needed`, or `reject`, and findings in the form ``[critical|major|minor] `file:line` – problem and suggested fix``. Only `critical` and `major` findings should block the merge. Fix the code, rerun the review if needed, and keep the final review file in the branch.

## Step 5: Write the PR description (`pr-description`)

Ask for the description when the branch is ready, for example "opis PR-a". The skill is written in Polish and is defined in [`pr-description/SKILL.md`](../../plugins/rezerwo-skills/skills/pr-description/SKILL.md). It reads the diff, uses `git diff main...HEAD` or a named diff file, and reads surrounding code only when the diff does not explain a changed function. It describes only what is in the diff and writes "Powód: do uzupełnienia przez autora" when the reason is not visible in code or comments.

The format is fixed:

- a first line `[obszar] Tytuł`, an imperative title of at most 72 characters, where the area is the module or directory that most changes belong to;
- `## Co się zmienia` with one item per behavior change, including concrete before and after values;
- `## Dlaczego` with one to three sentences;
- `## Jak sprawdzić` with checkboxes `- [ ]` that a reviewer can run without guessing;
- `## Ryzyka`, which must consider existing records, API clients, and user communication, or state "Brak zidentyfikowanych ryzyk" with a reason.

The description is limited to 2500 characters. The skill's output is only the description itself, so it can be pasted into the PR body.

## Step 6: Open the pull request and run app-check

Push the branch and open a pull request to `main`. Commit the plan and review files in `.plans/` with the PR, because the workshop rules say that plans and reviews are part of the pull request. Keep commit messages short and in English, as the root `AGENTS.md` asks.

The `app-check` workflow ([`app-check.yml`](../../.github/workflows/app-check.yml)) starts on `opened`, `synchronize`, and `reopened` events for PRs to `main` that touch `app/**` or `.plans/**`. Its jobs and their limits are described in [Pipeline app-check w GitHub Actions](../operations/app-check-pipeline.md); the points that matter for this workflow are:

- `build` runs when the PR changes anything under `app/`. It runs `bash app/setup.sh all` and then `bash app/check.sh all` on Linux. The Windows variant is `app/setup.ps1` and `app/check.ps1`. `setup.sh` restores and builds the API solution, validates configuration with the DbAdmin tool, initializes the local `dev.db` and `prod.db` files, and runs `npm ci` in `web/`. `check.sh` builds and tests the API solution with `dotnet`, then runs `npm run check` in `web/`. The local setup and checks are described in [Rezerwo application](../app/rezerwo-app.md).
- `plan-review` runs when a changed path is a top-level plan `.plans/<ID>.md` and the PR comes from the same repository. It runs the base copy of `rez-plan-review` on each changed plan.
- `impl-review` runs when `app/` changes and the PR comes from the same repository. It reviews the whole PR diff against the plan and ticket with the base copy of `rez-implementation-review`.
- `report` posts one comment on the PR with the build result, each review verdict, the number of findings by severity, the model, and the cost. It also uploads `metrics.json` and sends the trace to Langfuse.

The agent reviews in CI are read-only. They run `claude -p --bare` with `Read`, `Grep`, and `Glob` only, in a copy of the PR checkout that has `.claude`, `.github`, and `.mcp.json` removed and that carries deny rules for secrets and host paths. They return JSON that matches a schema instead of writing `.plans/` files, so the verdicts appear in the PR comment and the `plan-review` and `impl-review` artifacts rather than as new review files. The skills and scripts come from the base commit, and the PR code is treated as data that cannot change the verdict. The trust model is described in [Trust boundaries](../concepts/trust-boundaries.md).

No CI result blocks merge by itself. A developer should treat a red `build` as a stop sign, and read the review comment before asking for a human review. Pull requests from forks skip both agent reviews (`same_repo` is false), and the build still runs for them.

## Where the artifacts live

| Artifact | Created by | Location | Part of the PR |
|---|---|---|---|
| Plan | `rez-plan` | `.plans/<ID>.md` | Yes |
| Plan review | `rez-plan-review` | `.plans/<ID>-review.md` | Yes |
| Implementation | `rez-implement` | application files under `app/`, tests | Yes |
| Implementation review | `rez-implementation-review` | `.plans/<ID>-impl-review.md` | Yes |
| PR description | `pr-description` | PR body (text output) | No, pasted in |
| CI review verdicts | `app-check` agent reviews | PR comment, `plan-review` and `impl-review` artifacts | No |

Keep the ticket file in its original language. Plans and reviews are in English, as the root `AGENTS.md` and `app/AGENTS.md` require. The ticket identifier in the plan and review file names must match the ticket file name, because `agent-review.mjs` uses the same identifier to locate the ticket.

## How CI finds the ticket

For implementation review, the CI script looks for a ticket identifier in this order: the name of a changed plan file, the head branch name, and the PR title. It matches the pattern for identifiers such as `REZ-101` or `Z01`. If it finds no ticket file, the review still runs and says so. The plan review works the same way: it runs without the ticket when the ticket file is missing and reports that in the review.

This means the branch name and PR title should contain the ticket identifier. A missing identifier does not stop the review, but it weakens the check that each acceptance criterion has a step and a test.

## Failure modes and checks

- **Acceptance criterion without a step or test.** The `rez-plan-review` checklist asks for this mapping; a missing mapping is a finding to fix before implementing.
- **Implementation diverges from the plan.** `rez-implementation-review` reads the diff together with `.plans/<ID>.md` and the ticket; the skill's rules ask `rez-implement` itself to change only files the plan needs.
- **Build fails in CI.** `app-check` reports `failure` in the comment; the build uses `setup.sh all` before `check.sh all`, so a missing .NET 10 SDK or Node 22 shows up as a setup error with the install link printed by the script.
- **Review returns no verdict.** The CI script records `error` as the verdict and includes the run subtype in the summary; the report still posts.
- **Very large diff.** The CI script truncates the diff at 150,000 characters and marks the review as truncated.
- **Ticket file not found.** The review continues and names the missing ticket in the comment.
- **Budget limit.** Each agent review has a budget (`REVIEW_BUDGET_USD`, default 0.5) and a 10-minute timeout. Costs are reported per review in the comment and in the metrics.

## Workshop checklist

1. Read `app/tickets/REZ-101.md`, or an archived ticket from `app/archive/prior-tickets/` if you finish early.
2. Prepare the application: `cd app` and run `./setup.sh all` (Windows: `./setup.ps1 all`).
3. From the repository root, run `rez-plan`, then `rez-plan-review`, and repeat until the verdict is `ready`.
4. Run `rez-implement`, then run the narrow test for the change.
5. Run `rez-implementation-review` and fix `critical` and `major` findings.
6. Keep `.plans/<ID>.md` consistent with what was implemented before the PR is opened.
7. Run `pr-description` and paste the result into the PR body.
8. Open the PR, wait for `app-check`, and read the comment before asking for review.

The local `./check.sh all` run is the same check as the CI build, so a green local run predicts a green build on Linux. Do not run the agent reviews or the skill security and eval workflows locally unless needed: each run costs model budget.
