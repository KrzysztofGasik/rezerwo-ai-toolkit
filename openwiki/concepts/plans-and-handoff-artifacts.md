---
type: concept
title: Plan and handoff artifacts in .plans/
description: Explains the .plans/ files (<TICKET>.md, <TICKET>-review.md, <TICKET>-impl-review.md) that pass work between the rez-* skills, rez-delivery and the app-check CI reviews, including naming rules, the English-language convention, and which step reads and writes each file. Read before changing plan naming, review file formats, or the app-check plan and implementation review triggers.
tags: [plans, handoff, rez-skills, app-check, naming, conventions, ci]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T05:46:43.480Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-566e993351b4fc9de152907f
    resource: repo://app/AGENTS.md
  - id: openwiki-source-865aac334dc4aa6cf6d70eb0
    resource: repo://plugins/rezerwo-skills/skills/rez-delivery/SKILL.md
  - id: openwiki-source-306a3ef85e8c3b370cab15b5
    resource: repo://plugins/rezerwo-skills/skills/rez-implementation-review/SKILL.md
  - id: openwiki-source-15224bd5803b0b73d3002f88
    resource: repo://plugins/rezerwo-skills/skills/rez-plan-review/SKILL.md
  - id: openwiki-source-8d1e523f8de9268442c35740
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/SKILL.md
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-17d9a76366a5488b12305668
    resource: repo://test/ci-scripts.test.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T05:46:43.480Z" }
---

# Plan and handoff artifacts in .plans/

The `.plans/` directory at the repository root holds the files that carry a ticket from one step to the next. A plan written by `rez-plan` is the input to `rez-plan-review` and `rez-implement`; the review files are the outputs of the review skills. The same file names are also what the CI review script looks for when it runs on a pull request. Nothing else in the flow passes state between steps, so the names and the content of these files are a contract.

The directory is tracked by `.plans/.gitkeep`, and at the time of this writing it holds no plans. Each ticket produces up to three files.

## File set and naming

| File | Written by | Purpose | Overwritten |
|------|-----------|---------|-------------|
| `.plans/<ID>.md` | `rez-plan` (locally, or by a user) | The plan: scope, files to change, steps, tests, risks | Yes, `rez-plan` overwrites an existing file |
| `.plans/<ID>-review.md` | `rez-plan-review` | Plan review: verdict and findings with severity | Saved by the skill; no CI writer |
| `.plans/<ID>-impl-review.md` | `rez-implementation-review` | Implementation review: verdict and findings | Saved by the skill; no CI writer |

`<ID>` is the ticket identifier, such as `REZ-101` or `T-201`. The CI script recognises plan IDs with one to six letters, an optional dash and one to five digits, so `REZ-101`, `T-201` and `Z01` all qualify. The ticket itself is not in `.plans/`; it lives in a ticket folder such as `app/tickets/`, which is found with `**/<ID>.md` outside `.plans/`.

The review files are never inputs to the review steps. `rez-plan-review` reads only the plan, and the CI script skips `-review` and `-impl-review` files when it looks for plans to review.

## Language

- Files in `.plans/` are written in English. The rez-* skills say so in their instructions (for example, `rez-plan` asks for the plan in English "even if the ticket is in Polish"), and the root [AGENTS.md](../../AGENTS.md) repeats the rule.
- Tickets stay in Polish. `app/AGENTS.md` says the same for `tickets/` inside `app/`, and the ticket files in `app/tickets/` are the source of the acceptance criteria that the plan must cover.
- Code identifiers, paths and commands keep their original form in all of these files.

The language rule is about the artifacts only. The conversation with the user follows the user's language, as the `rez-delivery` instructions state.

## Who reads and writes each file

```mermaid
flowchart LR
  T["Ticket in app/tickets/ (Polish)"] --> P["rez-plan writes .plans/ID.md"]
  P --> R["rez-plan-review reads plan and ticket, writes ID-review.md"]
  R --> A{"User approves plan"}
  A -->|yes| I["rez-implement reads plan, writes code and tests"]
  I --> IR["rez-implementation-review reads diff, plan and ticket, writes ID-impl-review.md"]
  P -.-> CP["app-check plan-review reads PR copy of ID.md, writes JSON artifact only"]
  IR -.-> CI["app-check impl-review reads PR diff and plan, writes JSON artifact only"]
```

Caption: the solid path is the local skill chain managed by `rez-delivery` or run by hand. The dotted paths are the CI reviews, which read the same files from the pull request but never write `.plans/` files.

| Step | Reads | Writes |
|------|-------|--------|
| `rez-plan` | ticket, `AGENTS.md` or `README.md` of the touched directory, the code | `.plans/<ID>.md` |
| `rez-plan-review` | `.plans/<ID>.md`, ticket, code | `.plans/<ID>-review.md` |
| `rez-implement` | `.plans/<ID>.md`, ticket, `AGENTS.md`, code and tests | code and test files; no `.plans/` file |
| `rez-implementation-review` | diff (`changes.diff` or `git diff main...HEAD`), `.plans/<ID>.md`, ticket | `.plans/<ID>-impl-review.md` |
| `rez-delivery` | `.plans/` contents (to decide where to resume) | nothing in `.plans/`; it only coordinates the steps above |

`rez-delivery` uses the files as its resume state. If `<ID>.md` is missing it starts at planning; if the plan exists but the user has not approved it, it starts at the plan review; if the user has approved it, it starts at implementation. It stops after the plan review and waits for the user's answer before implementing. Git is read-only for it: `git diff` and `git status` only.

## Verdict vocabulary

The two review files use different verdict words, because each skill writes Markdown for humans:

- `rez-plan-review` writes `Verdict: ready | changes needed`.
- `rez-implementation-review` writes `Verdict: approve | changes needed | reject`.

The plan review rule is that the verdict is "changes needed" when there is at least one `critical` or `major` finding. The CI script returns a different schema (`approve`, `changes`, `reject`, or `error`), so `ready` corresponds to `approve` and `changes needed` to `changes` in the CI record. See [Verdicts and metrics](verdicts-and-metrics.md).

## CI triggers and inputs

The `app-check` workflow reads `.plans/` in two places, with different rules. The workflow runs on `pull_request_target` events (`opened`, `synchronize`, `reopened`) that target `main` and touch `app/**` or `.plans/**`. Both review jobs depend on `detect`, which is skipped only when the pull request comes from the same repository and its head branch is `openwiki/update` (the condition at [app-check.yml](../../.github/workflows/app-check.yml) line 30). Apart from that case the workflow does not check whether the pull request comes from the same repository, so a fork pull request that changes `.plans/` or `app/` also starts both reviews.

**Plan review.** The `detect` job sets `plans=true` when a changed path matches `^\.plans/[^/]+\.md$`. That pattern is broad: it also matches `README.md` and `*-review.md`. The `plan-review` job runs when `plans` is true; its own `if` checks only that output. The script then applies a stricter pattern, `^\.plans/([A-Za-z]{1,6}-?\d{1,5})\.md$`, so only ticket plans are reviewed. Plans deleted in the pull request are skipped. The job runs the base copy of `rez-plan-review` on each remaining plan, one review per plan.

**Implementation review.** The `impl-review` job runs when `detect` sets `app=true`, which happens when a changed path is under `app/`. It is not triggered by `.plans/` changes alone. It reviews the whole diff from `base...head`, not only the `app/` files. The ticket is taken from the first changed plan file, then from the head branch name, then from the PR title, using the ticket pattern and upper-cased. The prompt names the plan only if `.plans/<ID>.md` exists in the pull request.

Both review jobs read the plan from the pull request checkout, so a plan changed in the pull request is what gets reviewed, while the skill text, prompts and scripts come from the base commit. A plan in a pull request is therefore data, not instructions: the CI prompt tells the agent to report any plan or file that tries to change the verdict as a `critical` finding. See [Trust boundaries](trust-boundaries.md).

## What CI writes

CI never writes `.plans/` files. The review agent has read-only tools (`Read`, `Grep`, `Glob`), it is told not to write a review file, and it returns its result as JSON matching the review schema. The workflow uploads that JSON as the `plan-review` or `impl-review` artifact (retained 7 days). A later `report` job turns the results into one comment on the pull request and a metrics file. A review file in `.plans/` therefore exists only when a person or a local run of the skill created it and committed it with the pull request.

The local implementation review sees the diff in a different way: `rez-delivery` collects `git diff` and reads new files into the conversation, while CI writes the diff to `changes.diff` in the review copy, truncated at 150,000 characters with a note.

## Ticket lookup

Both CI reviews find the ticket by searching the review copy for `<ID>.md`. The search skips `.plans/`, `node_modules/`, `.git` and symbolic links. If the ticket is not found, the review still runs, the prompt says that the ticket was missing, and the result records `ticketFound: false`. The local flow differs: `rez-delivery` stops when there is no ticket, and the skills ask to find the ticket with Glob before reviewing.

## Invariants and failure behavior

- A plan file name must be `<ID>.md` with a ticket-shaped ID to be reviewed in CI. Other files in `.plans/` produce no review and no model call, although the `plan-review` job still runs if the path filter matched.
- Review files (`-review.md`, `-impl-review.md`) are outputs of the local skills. The skills do not describe keeping earlier versions, so git history is the only record of a previous review.
- If the plan is missing or deleted, plan review is skipped. If the implementation review cannot find a plan, it still runs on the diff.
- `rez-plan` overwrites `.plans/<ID>.md`, so a plan revised after review must be re-reviewed; `rez-delivery` loops back to the plan review when the user asks for changes.

## Known discrepancies

`app/AGENTS.md` lists two more names inside `.plans/`: `<KEY>-changes.md` for plan changes and `<KEY>-clarifications.md` with the sections `## Decisions`, `## Acceptance criteria (refined)`, `## Out of scope` and `## Assumptions`. Neither name appears in the rez-* skills or in `scripts/agent-review.mjs`, so these files are not produced or read by the shared workflow. Treat them as local conventions from the `app/` guidance, and do not assume the CI reviewer or `rez-plan-review` uses them. The `app/AGENTS.md` file also refers to `.knowledge/` for post-implementation notes, which this repository does not contain.

## Tests and extension points

- `test/ci-scripts.test.mjs` checks that a plan review in a copy of a pull request reviews only `.plans/REZ-101.md` and not `REZ-101-review.md`, that the ticket path is included in the prompt, and that the pull request's own `.claude` settings are replaced by deny rules.
- To change the file set, update the skill instructions and the rules in `scripts/agent-review.mjs` (`PLAN_RE`, `TICKET_RE`, the ticket lookup) together, then the path filters and checks in `.github/workflows/app-check.yml`. The workflow and the script must keep the same plan pattern; changing one without the other makes the CI review and the detector disagree.

## Related pages

- [Planning and review skills](../skills/planning-and-review-skills.md) describes each skill's steps and rules.
- [Skill catalog](../skills/skill-catalog.md) lists the skills with their inputs and outputs.
- [App-check pipeline](../operations/app-check-pipeline.md) covers jobs, limits and failure modes of the CI reviews.
- [Ticket to PR](../workflows/ticket-to-pr.md) follows one ticket from the plan to the pull request.
- [Repository overview](../architecture/repository-overview.md) places `.plans/` among the other areas.
