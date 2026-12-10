---
type: "Reference"
title: "GitHub Integration: Checkouts, Labels, Artifacts, and Comments"
description: "How the skill-check and app-check workflows use GitHub: trusted base versus untrusted PR checkouts, job-to-job artifacts and retention, the marker-based PR comment upsert, the run-eval label lifecycle, fork-PR behavior, and per-job token scopes."
tags: [github-actions, ci, pull-requests, artifacts, pr-comments, permissions, skill-check, app-check]
openwiki_generated: true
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
  - id: openwiki-source-f317ee207e1653d2033c81a4
    resource: repo://CONTRIBUTING.md
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-42e6e72db2edf0e7ba9927f2
    resource: repo://scripts/app-report.mjs
  - id: openwiki-source-ba7e5d3d8f71732d28f83746
    resource: repo://scripts/changed-skills.mjs
  - id: openwiki-source-c3b4d9045a6078d749d50c0d
    resource: repo://scripts/lib/github.mjs
  - id: openwiki-source-0cb0d19b03b774eb62ef10f7
    resource: repo://scripts/report.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-4ed0041efde0dbb9c8e4d560
    resource: repo://scripts/to-langfuse.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---


# GitHub Integration: Checkouts, Labels, Artifacts, and Comments

This page explains how the CI in this repository talks to GitHub. It covers the two pull request workflows, [`skill-check.yml`](../../.github/workflows/skill-check.yml) and [`app-check.yml`](../../.github/workflows/app-check.yml), the shared REST helper in [`scripts/lib/github.mjs`](../../scripts/lib/github.mjs), and the report scripts that write the PR comment. The other workflows (`langfuse-pr-closed`, `openwiki`, `openwiki-update`) are mentioned only where they touch the same GitHub surfaces. Fixtures, demo code, `node_modules/`, and tests are out of scope.

The main rule is that the scripts, prompts, skills, and schemas always come from the base commit, while code and skill text from the pull request are treated as data. The rest of the design follows from that rule.

## Checkouts: trusted base and untrusted head

Every job that runs repository scripts checks out the base commit into `trusted/`, and the jobs that read PR content also check out the head commit into `pr/`. The `app-check` `detect` job and the `build` job check out only the head, because they only inspect paths or build PR code:

- The report jobs use only the base checkout (`trusted/`). `report.mjs` and `app-report.mjs` run from there. The `gate` job checks out nothing and reads only job results.
- `detect` in `skill-check` checks out the head with `fetch-depth: 0` and the base into `trusted/`, so that `changed-skills.mjs` can diff `BASE_SHA...HEAD_SHA`. The script itself runs from `trusted/` and reads the PR tree only as data through `--repo pr`.
- `lint`, `security`, and `eval` check out both trees. They run the base scripts against the PR's skill directories (`pr/<skill>`).
- In `app-check`, `build` checks out only the head and runs `app/setup.sh` and `app/check.sh` from the PR. It is the only job that executes PR code, and it has no secrets and only `contents: read`.
- `plan-review` and `impl-review` check out base and head. `agent-review.mjs` takes its skill text from the base (`ROOT`), so a PR cannot replace the reviewer's instructions.

Every checkout sets `persist-credentials: false`, so the job token is not left in the git configuration for later steps.

## Pinned actions

All `uses:` references are pinned to full commit SHAs, with the release shown in a trailing comment. The seed workflows use `actions/checkout` at `v7.0.1`, `actions/setup-node` at `v7.2.0`, `actions/setup-dotnet` at `v6.1.0`, `actions/upload-artifact` at `v7.0.2`, and `actions/download-artifact` at `v8.0.2`. The Claude Code CLI is installed at the version pinned in `CLAUDE_CODE_VERSION` (`2.1.340`). Changing an action means changing its SHA in the workflow file, which is covered by the `.github/` ownership rule in [Repository Layout and Area Owners](../architecture/repository-overview.md).

## Permissions and secrets per job

Both workflows set `permissions: {}` at the workflow level, so no job receives a token scope it does not ask for. Each job then grants only what it needs:

| Job | Token scopes | Secrets in scope |
|---|---|---|
| `skill-check` `detect`, `lint`, `security`, `eval` | `contents: read` | `ANTHROPIC_API_KEY` only in `security` and `eval` |
| `skill-check` `report` | `contents: read`, `pull-requests: write`, `issues: write` | `LANGFUSE_*` only in the Langfuse step |
| `skill-check` `gate` | `{}` | none |
| `app-check` `detect`, `build` | `contents: read` | none |
| `app-check` `plan-review`, `impl-review` | `contents: read` | `ANTHROPIC_API_KEY` |
| `app-check` `report` | `contents: read`, `pull-requests: write`, `issues: write` | `LANGFUSE_*` only in the Langfuse step |

Write access to pull requests and issues therefore exists only in the two report jobs. These jobs never run model code: they consume JSON artifacts and post a comment with `GITHUB_TOKEN` passed through the environment. The `langfuse-pr-closed` workflow adds `actions: read` so that its script can list workflow runs for the PR branch.

Model-calling steps are also restricted to same-repository PRs. Fork PRs do not receive `ANTHROPIC_API_KEY`, so their `security`, `eval`, and review jobs are skipped by an `if:` on `same_repo`.

## Artifacts between jobs

Jobs pass results to the report job through `actions/upload-artifact`. Each artifact has a fixed name and retention.

| Workflow | Artifact | Produced by | File uploaded | Retention |
|---|---|---|---|---|
| `skill-check` | `lint` | `lint` | `out/lint.json` | 7 days |
| `skill-check` | `security` | `security` | `out/security.json` | 7 days |
| `skill-check` | `eval` | `eval` | `out/evals/` (one JSON per skill) | 7 days |
| `skill-check` | `metrics` | `report` | `metrics.json` | 30 days |
| `app-check` | `plan-review` | `plan-review` | `out/plan.json` | 7 days |
| `app-check` | `impl-review` | `impl-review` | `out/impl.json` | 7 days |
| `app-check` | `metrics` | `report` | `metrics.json` | 30 days |

`app-check` has no artifact for the build. Its result is passed to `app-report.mjs` as the environment variable `BUILD_RESULT` from `needs.build.result`.

The report job runs `actions/download-artifact` with `path: out` and no `name`. This extracts every artifact of the run into a subdirectory named after it, and the report command lines depend on that layout: `out/lint/lint.json`, `out/security/security.json`, `out/eval/` for skill-check, and `out/plan-review/plan.json`, `out/impl-review/impl.json` for app-check. The `metrics` artifact is written by the report job itself and is not downloaded back. Its file is read directly by the Langfuse step.

Upload steps for lint, security, eval, and the reviews use `if: always()`, so partial results survive a failed step. The lint, security, eval, and review uploads use `if-no-files-found: ignore`, so a missing file produces a missing artifact rather than a failed upload. The report scripts treat a missing file as an empty result list (`readJson` returns `null` when the path does not exist).

```mermaid
flowchart TD
  D["detect: changed skills and labels"] --> L["lint: uploads lint"]
  L --> S["security: uploads security"]
  S --> E["eval: uploads eval when run_eval"]
  L --> R["report: download-artifact into out"]
  S --> R
  E --> R
  R --> C["report.mjs: upsert PR comment"]
  R --> M["metrics.json: uploaded 30 days"]
  M --> LF["to-langfuse.mjs"]
  C --> RL["delete run-eval label"]
  L --> G["gate: reads needs results"]
  S --> G
```

Caption: the `skill-check` job graph. Artifacts flow from `lint`, `security`, and `eval` into `report`, while `gate` decides from job results, not from the comment.

## Gate and report conditions

Two decisions depend on job results rather than on comment text.

`gate` is the only required check. It runs with `if: always()` and fails in this order:

1. when `detect` did not succeed,
2. when the PR changes skills from a fork (`count != 0` and `same_repo != true`), with a message that points to [CONTRIBUTING.md](../../CONTRIBUTING.md),
3. when `lint` or `security` did not succeed.

A PR with no skill changes passes `gate` immediately. `eval` is not in its `needs`, so eval results never affect it.

The `report` job of `skill-check` runs only when `detect` succeeded, the PR is from the same repository, and at least one skill changed. That means a PR without skill changes gets a green `gate` but no comment. The `report` job of `app-check` runs for same-repository PRs with `always()`. Since `app-check` has no gate, its review verdicts are advisory and never block the PR.

The report script does not own the gate decision. If `lint.json` is missing, `report.mjs` renders the lint verdict as `pass` (`l?.verdict ?? "pass"`), but the gate still fails because `needs.lint.result` is not `success`. The comment is for people; `gate` is for merging.

## Upserting one PR comment

Both report scripts publish a single comment per PR and update it on later pushes. The shared helpers are in [`scripts/lib/github.mjs`](../../scripts/lib/github.mjs):

- `github(path, init)` calls `https://api.github.com/repos/${GITHUB_REPOSITORY}${path}` with `Authorization: Bearer ${GITHUB_TOKEN}`, the `application/vnd.github+json` accept header, and `x-github-api-version: 2022-11-28`.
- `findComment(pr, marker)` lists the PR's issue comments in pages of 100, for at most 10 pages. It returns the first comment whose `user.type` is `Bot` and whose body contains the marker. Only bot comments qualify, so a marker pasted by a human cannot take over the report.
- `upsertComment(pr, marker, body)` sends a `PATCH` to `issues/comments/{id}` when a matching comment exists, and a `POST` to `issues/{pr}/comments` otherwise.

```mermaid
sequenceDiagram
  participant R as report.mjs
  participant G as GitHub REST API
  R->>G: GET issue comments, pages 1 to 10
  G-->>R: comment list
  alt Bot comment with marker found
    R->>G: PATCH issues comments by id
  else Not found
    R->>G: POST issue comments
  end
```

Caption: the upsert in `upsertComment`. The lookup is by marker and author type, not by stored comment id.

Markers and their owners:

- `<!-- skill-check-report -->` is written by `report.mjs` for skill-check.
- `<!-- app-check-report -->` is written by `app-report.mjs` for app-check.
- `<!-- skill-check-eval-start -->` and `<!-- skill-check-eval-end -->` delimit the eval section inside the skill-check comment.

The eval section has a carry-over rule. When this run did not evaluate anything and the script is posting, `report.mjs` reads the existing comment, extracts the block between the eval markers, and reuses it under the heading `Eval z wcześniejszego commita` (Polish for "Eval from an earlier commit"). The comment then shows the last eval result, not an empty section. `app-report.mjs` has no equivalent carry-over.

Two limits follow from the lookup. Only the first 1,000 comments on the PR are searched, so on a very long PR the script posts a new comment instead of updating the old one. A run with `--comment` and without `--post` does not read or update the PR comment at all; the workflows always pass `--post` and separately append `comment.md` to `$GITHUB_STEP_SUMMARY`.

`report.mjs` also contains a `--fork` branch that writes a fixed explanation for fork PRs (no secrets, model steps skipped, pointer to CONTRIBUTING.md). No workflow in `.github/workflows/` calls it, so in the current repository a fork PR gets no PR comment at all. The no-secrets explanation reaches the contributor only through the `gate` error annotation, which is the same explanation the `--fork` branch would post.

## Untrusted text: `safe()` and `redact()`

Lint messages, security summaries and reasons, quotes from skill files, eval case ids, and agent review summaries and findings all come from text the PR controls or from a model that read the PR. Before any of it reaches a comment, the report scripts pass it through `safe()` from [`scripts/lib/github.mjs`](../../scripts/lib/github.mjs). The function does four things, in order:

1. `redact()` masks Anthropic and Langfuse secret key patterns (`sk-ant-…`, `sk-lf-…`) and the literal values of `ANTHROPIC_API_KEY`, `LANGFUSE_SECRET_KEY`, and `GITHUB_TOKEN` when they are at least eight characters long.
2. Each `@` gets a zero-width space after it, so the text cannot mention users or teams.
3. `<` becomes `&lt;`, so the text cannot open HTML markup.
4. Newlines become spaces, so one finding stays on one list line.

The security quote is truncated to 200 characters after `safe()`. Reviewer and security text is never trusted as formatting.

Two inputs are interpolated without `safe()`. Skill names appear in backticks in the table, which is safe because `changed-skills.mjs` accepts only paths matching `plugins/<plugin>/skills/<name>` with lowercase letters, digits, and hyphens. It exits with an error for any other name. Numbers and model names are formatted by the scripts themselves.

`redact()` is called only from `safe()`, so it protects comments and the step summary, which is where report text is published. The raw JSON artifacts are not redacted; they are readable only by the people and jobs that can download artifacts from the run.

## The `run-eval` label lifecycle

The `run-eval` label is the only way to ask for an eval on a PR:

1. A label change fires the `labeled` event, which is in the `skill-check` trigger list. The workflow runs again with the label present. Removing a label fires `unlabeled`, which is not in that list, so removal does not start a run.
2. `detect` computes `run_eval` with `contains(github.event.pull_request.labels.*.name, 'run-eval')`.
3. The `eval` job runs only when `run_eval` is `true` and the PR is from the same repository. Each changed skill is evaluated; failures are warnings, not job failures.
4. In the `report` job, the step `Remove run-eval label` runs whenever `run_eval` was `true`, whatever the eval outcome. It calls `gh api -X DELETE repos/${GITHUB_REPOSITORY}/issues/${PR_NUMBER}/labels/run-eval || true`, so a failed removal does not fail the job.

The label is consumed once per request. A contributor who wants another eval adds the label again, and that addition re-runs the whole workflow.

## Concurrency

Both workflows use `concurrency` with group `skill-check-<PR number>` or `app-check-<PR number>` and `cancel-in-progress: true`. A new push or label event for the same PR cancels the run in progress. Each run finds and updates the comment on its own, by marker, so the newest run's result replaces the older one in the same comment.

## Operations and failure modes

- `GITHUB_REPOSITORY`, `GITHUB_TOKEN`, and `PR_NUMBER` must be set for the report scripts to post. `PR_NUMBER` is what the report jobs pass from `github.event.pull_request.number`; without it, `report.mjs` sends `null` into the comment API path and the post fails.
- Changing the marker strings (`skill-check-report`, `app-check-report`, `skill-check-eval-start/end`) orphans existing comments. The next run posts a new comment and the old one stays on the PR.
- A forked PR gets no comment from either workflow. Its feedback is the `gate` error message (which says the PR has no secrets and points to [CONTRIBUTING.md](../../CONTRIBUTING.md)). Wiring `report.mjs --fork --post` into the `report` job would add a comment, but that is a workflow change, not current behavior.
- `to-langfuse.mjs --pr-closed` lists `skill-check` and `app-check` runs for the PR branch through `github()` and posts a `merged` score on each trace. The workflow for this, `langfuse-pr-closed`, runs only for same-repository PRs. Langfuse errors never fail CI; the script reports them as warnings.

## Extension points

- To add a new comment section, add a marker, render it through `safe()`, and go through `upsertComment` so it updates instead of duplicating.
- To add an artifact, give it a name in the producing job with `if: always()` where partial output is useful, and read it in the report job under `out/<name>/`.
- To add a PR-facing API call, use `github(path, init)`. It already applies the token, the API version, and the repository base URL.
- Any new script that reads PR text must treat it as data and go through `safe()` before writing it to a comment.

## Related pages

- [Verdicts, Severity Levels, and Metrics](../concepts/verdicts-and-metrics.md) defines the verdict values and the `metrics.json` schema that these artifacts carry.
- [Repository Layout and Area Owners](../architecture/repository-overview.md) lists the CODEOWNERS rules for `.github/` and `scripts/`.
