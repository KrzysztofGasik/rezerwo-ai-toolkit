---
type: operations
title: Skill-check pipeline in GitHub Actions
description: How the skill-check workflow runs on pull requests, which jobs gate a PR (detect, lint, security, eval, report, gate), when each job runs, which scripts and PR files it trusts, what artifacts and PR comments it produces, and how fork PRs are handled. Read before changing the workflow or its gate.
tags: [ci, github-actions, skill-check, operations, gate, artifacts, fork-prs, timeouts]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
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
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-4ed0041efde0dbb9c8e4d560
    resource: repo://scripts/to-langfuse.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# Skill-check pipeline in GitHub Actions

The `skill-check` workflow (`.github/workflows/skill-check.yml`) checks the skills that a pull request changes. It runs six jobs: `detect`, `lint`, `security`, `eval`, `report`, and `gate`. Only `gate` is meant to be a required status check. `gate` turns the results of `lint` and `security` into the PR result. `eval` is opt-in and only reports results. `report` posts the PR comment and metrics.

This page describes the job graph, the conditions under which each job runs, the timeouts, the artifacts, and the fork-PR behavior. For the trust rules behind the checkout layout, see [Trust boundaries](../concepts/trust-boundaries.md). For what each script does internally, see [CI scripts toolchain](../architecture/ci-scripts-toolchain.md).

## Triggers, concurrency, and permissions

The workflow runs on `pull_request` events of types `opened`, `synchronize`, `reopened`, and `labeled`, for PRs that target `main`. It has no path filter. A PR that changes no skills still runs, so that `gate` always produces a result. Two consequences follow from this design:

- **Why `gate` always runs.** A required check that is skipped counts as success on GitHub. If `gate` were skipped, a PR could merge without any check having decided anything. So `gate` has `if: always()`, and the workflow has no path filter that could skip the whole run. A PR without skill changes gets `count == 0` from `detect`, and `gate` passes after recording that decision.
- **Why `labeled` is a trigger.** The `run-eval` label is the on-demand request for the model eval. Adding the label fires a `labeled` event, and that event starts a new run, which then reaches `eval`. Any other label also starts a run. The workflow's own comment gives the reason: `labeled` re-runs the whole pipeline, so `gate` is never skipped. Removing the label does not fire a run, because `unlabeled` is not a trigger (see [report](#report)).

Concurrency uses the group `skill-check-<PR number>` with `cancel-in-progress: true`. A new event for the same PR cancels the run in progress. That includes a run that is in the middle of `eval`.

The top-level `permissions` is `{}`. Each job then sets its own permissions:

- `detect`, `lint`, `security`, and `eval` only have `contents: read`.
- `report` also has `pull-requests: write` and `issues: write`, because it posts the comment and removes the label.
- `gate` has `permissions: {}`.

Environment variables are pinned at the workflow level: `CLAUDE_CODE_VERSION` is `2.1.340`, `NODE_VERSION` is `22`, and `BASE_SHA` and `HEAD_SHA` come from the PR's base and head commit SHAs. The Claude Code CLI is installed globally with `npm i -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}"`, and only in the `security` and `eval` steps that call the model. Every `actions/checkout`, `actions/setup-node`, `actions/upload-artifact`, and `actions/download-artifact` step is pinned to a full commit SHA, with the release tag in a trailing comment. Every checkout sets `persist-credentials: false`.

## Job graph

```mermaid
flowchart TD
    detect["detect: changed-skills"] --> lint["lint: lint-skill"]
    detect --> security["security: security-review"]
    lint --> security
    security --> eval["eval: run-eval with label"]
    detect --> report["report: report.mjs"]
    lint --> report
    security --> report
    eval --> report
    detect --> gate["gate: decide"]
    lint --> gate
    security --> gate
```

Caption: the `needs` graph of the skill-check jobs. `gate` depends only on `detect`, `lint`, and `security`, so `eval` never affects the required check.

| Job | Needs | Runs when | Timeout (min) | Output or artifact |
|---|---|---|---|---|
| `detect` | none | always | 5 | outputs `skills`, `count`, `same_repo`, `run_eval` |
| `lint` | `detect` | `count != '0'` | 5 | artifact `lint` (`lint.json`) |
| `security` | `detect`, `lint` | `count != '0'` and `same_repo == 'true'` | 10 | artifact `security` (`security.json`) |
| `eval` | `detect`, `security` | `run_eval == 'true'` and `same_repo == 'true'` | 30 | artifact `eval` (`out/evals/*.json`) |
| `report` | `detect`, `lint`, `security`, `eval` | `always()`, `detect` succeeded, `count != '0'`, and `same_repo == 'true'` | 5 | artifact `metrics` (`metrics.json`), PR comment |
| `gate` | `detect`, `lint`, `security` | `always()` | 2 | the required check result |

`eval` and `report` have a `needs` on a job that might be skipped. Because `eval` has no `always()`, it runs only when `security` succeeded. Since `security` runs one review per changed skill and fails if any skill is blocked, one blocked skill means that no skill in the PR is evaluated. `report` uses `always()`, so it still runs when `lint`, `security`, or `eval` failed or was skipped. It only needs `detect` to have succeeded.

## Where scripts and PR content come from

Every job that runs a script checks out two trees:

- `trusted/` at `BASE_SHA`. All scripts, prompts, schemas, and fixtures come from here.
- `pr/` at `HEAD_SHA`. This tree is read only as data. The workflow passes skill directories from it to the scripts as arguments.

This has a direct consequence for PR authors. A PR that changes only `scripts/`, `.github/`, or anything else outside `plugins/*/skills/*` does not run the new code. Its `count` is `0`, so `gate` passes without checking those changes. Changes to the pipeline take effect only after they reach `main`.

The `detect` job runs `changed-skills.mjs` from `trusted/` against the `pr/` checkout. It diffs `base...head` and keeps only paths that match `plugins/<plugin>/skills/<skill>/...`. A skill is kept only when its directory still exists at head. A directory that exists but has no `SKILL.md` is still kept, so that `lint` can block it. Skill names must match a strict lowercase pattern. If a name does not match, the script exits with `1`, `detect` fails, and `gate` fails.

## Jobs

### detect

`detect` produces four outputs that the other jobs use:

- `skills`: a JSON array of skill directories, for example `["plugins/<plugin>/skills/<name>"]`.
- `count`: the length of that array. Later jobs test `count != '0'`.
- `same_repo`: `true` when `github.event.pull_request.head.repo.full_name` equals `github.repository`.
- `run_eval`: `true` when the PR has the `run-eval` label.

### lint

`lint` runs only when `count` is not `0`. It runs for fork PRs too, because it does not require `same_repo`. It installs trusted script dependencies with `npm ci --ignore-scripts` and runs `lint-skill.mjs` on each `pr/<skill>` directory. The script makes no model call and needs no secrets. It blocks contract violations, such as a missing or mismatched `name`, a missing `description`, a skill that declares hooks, an unrestricted `Bash` in `allowed-tools`, a script file inside the skill, or an `evals/cases.yaml` with fewer than 2 or more than 3 cases. It also blocks risk patterns such as `curl`, `wget`, `.env` references, and `rm -rf`, and any URL whose host is outside the allowed list. The result is written to `out/lint.json` and uploaded as the `lint` artifact, even when the step fails.

### security

`security` runs only when `count` is not `0` and `same_repo` is `true`. Before it runs, `lint` must have succeeded, because `security` depends on `lint`. The job installs trusted dependencies and `@anthropic-ai/claude-code` at the pinned version, then runs `security-review.mjs` on each changed skill directory.

`ANTHROPIC_API_KEY` appears only in this step's `env`, next to `SKILLS`, `TRUSTED_DIR`, and `PR_DIR`. The script reviews each skill in turn. A `block` or `error` verdict for any skill makes the script exit with `1`. The `security` artifact is uploaded with `if: always()`.

Each model review is capped at `SECURITY_BUDGET_USD` (default `0.3` USD) and a 180-second timeout per call. The review runs in a sandbox copy of the skill, with read-only tools.

### eval

`eval` runs only when the PR carries the `run-eval` label and `same_repo` is `true`. It also needs `security` to have succeeded. Because `security` fails when any changed skill is blocked, a blocked skill also prevents evaluation of the other changed skills in the same PR.

The step loops over the changed skills in order, and runs `run-eval.mjs` once per skill:

- If `trusted/<skill>/SKILL.md` exists, the script compares the PR version with the base version (`--baseline trusted/<skill>`). This is the "before and after" comparison.
- If the skill is new, no baseline is passed, and the script compares the skill with and without itself.
- Each call writes `out/evals/<name>.json`.

If a `run-eval.mjs` call fails, the loop prints `::warning::Eval <name> zakończył się błędem` and moves on to the next skill. One skill's failure does not stop the others. The warning only fires when the process exits non-zero, for example on a usage error, on unloadable `cases.yaml`, or on an uncaught exception. A case that ends with an error status is recorded in the JSON and does not produce a warning.

The budget is passed through `EVAL_BUDGET_USD`, which defaults to `2` when the repository variable is unset. Each `run-eval.mjs` process keeps its own spend counter starting at zero. The budget therefore applies per skill, not to the whole job, so a run with several changed skills can spend up to that amount for each of them. Inside one process, each case variant is capped at `EVAL_CASE_BUDGET_USD` (default `0.5` USD), and each judge call is capped at `0.2` USD. Eval never affects `gate`. Its results appear in the PR comment and in `metrics.json`.

### report

`report` always runs once `detect` has succeeded and the PR has skill changes from a same-repo branch. It downloads all artifacts into `out/` and calls `report.mjs` with `--lint out/lint/lint.json`, `--security out/security/security.json`, `--eval-dir out/eval`, `--metrics metrics.json`, `--comment comment.md`, and `--post`.

The comment is created or updated by a marker. `report.mjs` and `findComment` only update a comment that a bot wrote, and that contains the marker. If the current run has no eval results, the previous eval section in the comment is kept and labeled as coming from an earlier commit. The comment text is also appended to `GITHUB_STEP_SUMMARY`.

After the comment step, `report` uploads `metrics.json` as the `metrics` artifact, sends it to Langfuse, and removes the `run-eval` label. Label removal runs only when `run_eval` was `true`, and its failure is ignored (`|| true`). Removing the label does not trigger a new run, because the workflow does not listen for `unlabeled`. The label therefore works as a one-shot request for eval. The label is removed only after the report step has run, so the request stays in place until the run has produced a report.

### gate

`gate` is the only job that turns lint and security results into a PR failure. It runs with `if: always()`, so it always reports a result. A skipped required check counts as success on GitHub, so `gate` must not be skipped. Its decision runs in this order:

```mermaid
flowchart TD
    a["detect result"] --> b{"detect succeeded?"}
    b -- no --> f1["fail: skills could not be determined"]
    b -- yes --> c{"count is 0?"}
    c -- yes --> p1["pass: PR changes no skills"]
    c -- no --> d{"same_repo is true?"}
    d -- no --> f2["fail: fork PR cannot run model checks"]
    d -- yes --> e{"lint succeeded?"}
    e -- no --> f3["fail: lint blocked a skill"]
    e -- yes --> g{"security succeeded?"}
    g -- no --> f4["fail: security review blocked a skill"]
    g -- yes --> p2["pass: lint and security passed"]
```

Caption: the decision logic of the `gate` step. Eval and report results are not inputs.

If `detect` did not succeed, `gate` fails. If `count` is `0`, it passes. If the PR is from a fork, it fails with an error message that asks the author to open the PR from a branch in this repository. Otherwise it fails if `lint` or `security` did not succeed. Because `lint` runs before `security`, a `lint` failure also skips `security`. `gate` then reports the lint message first.

## Conditions at a glance

| Condition | Effect |
|---|---|
| `count == 0` (no changed skills) | `lint`, `security`, `eval`, and `report` are skipped or do nothing. `gate` passes. |
| `same_repo != true` (fork PR) | `security`, `eval`, and `report` are skipped. `lint` still runs. `gate` fails if skills changed. |
| `run_eval != true` (no label) | `eval` is skipped. `report` still runs, and the comment says eval was not run. |
| `security` blocks or errors | `eval` is skipped for the whole PR. `report` still runs. `gate` fails. |
| `lint` blocks | `security` and `eval` are skipped. `report` still runs. `gate` fails. |

## Fork pull requests

A PR from a fork gets no secrets, so the model steps cannot run. The workflow handles it this way:

- `same_repo` is `false`, so `security`, `eval`, and `report` are skipped.
- `lint` still runs on the fork's files. It is deterministic and needs no secrets.
- `gate` fails when the fork PR changes at least one skill. The error message refers the author to `CONTRIBUTING.md` and asks for a PR from a branch in this repository.
- A fork PR that changes no skills gets `count == 0` and passes.

`scripts/report.mjs` has a `--fork` mode that would post a comment with the same explanation. No workflow calls that mode. For fork PRs, the only explanation a contributor sees in this workflow is the error message from `gate`.

## Artifacts and metrics

| Artifact | Produced by | Retention | Contents |
|---|---|---|---|
| `lint` | `lint` | 7 days | `lint.json` with per-skill verdicts and findings |
| `security` | `security` | 7 days | `security.json` with per-skill verdicts, categories, cost, and duration |
| `eval` | `eval` | 7 days | one JSON per skill in `out/evals/` |
| `metrics` | `report` | 30 days | `metrics.json` with run metadata, per-skill summaries, and totals |

`metrics.json` carries schema version `2`. It contains the run identifiers, the PR number, the head SHA, the author, `evalRequested`, per-skill lint and security counts and categories, and eval scores and costs. It does not contain finding messages or judge details, because findings can quote PR code. The per-case entries drop `checks` and `judge` before they are written. Totals include security and eval cost and a count of model calls.

The `metrics` artifact is also the input for the optional Langfuse upload. The upload step only sends data when both `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set. A failed upload is logged as a warning and does not fail the job.

## Timeouts

| Job | Timeout (min) | What happens on expiry |
|---|---|---|
| `detect` | 5 | Its result is not `success`, so `gate` fails. |
| `lint` | 5 | `security` is skipped and `gate` fails. |
| `security` | 10 | `eval` is skipped and `gate` fails. |
| `eval` | 30 | Upload steps might not run, so `report` may have no eval results. `gate` is not affected. |
| `report` | 5 | The comment or metrics may be missing. `gate` is not affected. |
| `gate` | 2 | The required check fails or stays pending. |

The model runs have their own limits as well. Per skill, `security-review.mjs` uses a budget of `0.3` USD and a 180-second timeout per model call. `run-eval.mjs` uses a per-case budget of `0.5` USD by default. Each judge call is capped at `0.2` USD. See [Verdicts and metrics](../concepts/verdicts-and-metrics.md) for how these numbers become verdicts.

## Operating notes

- Keep `gate` `if: always()` and keep its `needs` list to `detect`, `lint`, and `security`. Adding `eval` or `report` to `gate` would make an opt-in step block every PR.
- Keep `same_repo` in the `if` of every job that uses `ANTHROPIC_API_KEY` or writes to the PR.
- Keep the `ANTHROPIC_API_KEY` in its own step. Adding it to a job-level `env` would expose it to other steps in that job.
- Changes to scripts, prompts, or skill rules take effect only after they reach the base branch. A PR that changes the pipeline is checked by the pipeline that is already on `main`.
- When `eval` runs, a new event on the same PR, including another label, cancels it.

## Related pages

- [Trust boundaries](../concepts/trust-boundaries.md) explains why scripts come from the base commit and why PR content is treated as data.
- [CI scripts toolchain](../architecture/ci-scripts-toolchain.md) describes each script's inputs, outputs, and exit codes.
- [Eval harness](../architecture/eval-harness.md) explains how `run-eval.mjs` scores each case.
- [Verdicts and metrics](../concepts/verdicts-and-metrics.md) defines the verdict and score values used in the comment and metrics.
- [GitHub Actions and comments](../integrations/github-actions-and-comments.md) covers the comment marker and how the report updates it.
- [Skill contract](../concepts/skill-contract.md) lists the rules that `lint` enforces.
