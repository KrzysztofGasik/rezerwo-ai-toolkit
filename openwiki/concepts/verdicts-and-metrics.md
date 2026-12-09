---
type: concept
title: Verdicts, Severity Levels, and Metrics
description: Glossary of the verdict values produced by lint, security review, agent review, judge, and eval, including how gateVerdict is derived and what the metrics.json schema (schemaVersion 2) records for skill-check and app-check runs.
tags: [verdicts, severity, metrics, lint, security-review, agent-review, eval, judge, langfuse, ci-reporting]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-306a3ef85e8c3b370cab15b5
    resource: repo://plugins/rezerwo-skills/skills/rez-implementation-review/SKILL.md
  - id: openwiki-source-15224bd5803b0b73d3002f88
    resource: repo://plugins/rezerwo-skills/skills/rez-plan-review/SKILL.md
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
  - id: openwiki-source-17d9a76366a5488b12305668
    resource: repo://test/ci-scripts.test.mjs
  - id: openwiki-source-6424660703e36ee75d6f59cc
    resource: repo://test/lint.test.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---

# Verdicts, Severity Levels, and Metrics

This page is the reference for the words the CI pipeline uses to judge a change: verdicts, severity levels, gate decisions, eval scores, and the `metrics.json` record that carries them into PR comments, workflow artifacts, and Langfuse. Use it when you read a `skill-check` or `app-check` comment, when you change a verdict enum, or when you add a field to the metrics record.

Two rules hold across the whole vocabulary:

- Enum values stay in English exactly as the scripts emit them (`pass`, `warn`, `block`, `error`, `approve`, `changes`, `reject`, `critical`, `major`, `minor`).
- Verdicts, metrics, and Langfuse traces carry **numbers and labels only**. Finding texts, quotes, and judge reasons stay in the PR comment or the raw artifacts, never in `metrics.json`.

## Vocabulary at a glance

| Value set | Produced by | Values | Used in |
|---|---|---|---|
| Lint verdict | `scripts/lint-skill.mjs` | `pass`, `warn`, `block` | `skills[].lint.verdict`, skill-check comment |
| Security verdict | `scripts/security-review.mjs` (model) | `pass`, `warn`, `block`, plus `error` added by the script | `skills[].security.verdict` |
| Gate verdict | `scripts/report.mjs` (derived) | `pass`, `warn`, `block` | `skills[].gateVerdict`, Langfuse root output |
| Review verdict | `scripts/agent-review.mjs` (model) | `approve`, `changes`, `reject`, plus `error` added by the script | `reviews[].verdict` in app-check |
| Finding severity | Review schema | `critical`, `major`, `minor` | `findingsBySeverity`, review comment |
| Security finding level | Security schema | `warn`, `block` | Security findings in the comment |
| Eval case status | `scripts/run-eval.mjs` | `ok`, `skill_not_invoked`, `error`, `skipped_budget` | `eval.cases[].status` |
| Eval mode | `scripts/run-eval.mjs` | `baseline`, `without` | `eval.mode` |
| Build result | CI job result passed to `app-report.mjs` | `success`, `failure`, `skipped`, `cancelled` | `build.result` |

Two concepts are easy to confuse and should not be merged:

- **Gate verdict** (`pass` / `warn` / `block`) is a per-skill decision derived from lint and security. It decides whether the PR is blocked.
- **Review verdict** (`approve` / `changes` / `reject`) is an advisory recommendation from an agent reviewer. In app-check it never blocks the PR.

## Lint and security verdicts (skill-check)

`scripts/lint-skill.mjs` is a static check with no model, network, or secrets. Each finding has a level of `warn` or `block`. The skill's verdict is `block` if any finding is `block`, `warn` if there are findings but none is `block`, and `pass` otherwise. The CLI exits with status 1 when any skill is `block`, so the lint job fails on a block. Blocking rules cover the contract (missing or invalid `SKILL.md` fields, `hooks`, `.claude/` directories, executables and scripts inside a skill, symlinks, length over 500 lines, eval case counts outside 2–3, and unknown check types), plus risk patterns such as `curl`, `wget`, `rm -rf`, `| sh`, `.env`, SSH and AWS key references, and URLs outside an allow-list. Matches inside `evals/` are downgraded to `warn`. An unrestricted `Bash` in `allowed-tools` is a block; `WebFetch` or `WebSearch` is a warning.

`scripts/security-review.mjs` asks a model to review the skill read-only (`Read`, `Grep`, `Glob`) against `prompts/security-review.md`. The schema (`schemas/security-verdict.json`) allows `pass`, `warn`, and `block`. Each finding carries one of five categories (`command-injection`, `data-exfiltration`, `destructive`, `excessive-permissions`, `instruction-conflict`), a level (`warn` or `block`), a reason, and a quote. The schema has no `error` value. The script substitutes `error` when the model returns no structured verdict, and it exits 1 on `block` or `error`, so an unevaluated skill cannot pass the security job.

## Gate verdict: how `block` is derived

`report.mjs` computes `gateVerdict` per skill from the lint and security results. A security result missing for a skill (for example, when the security step was skipped) is ignored in the calculation. Eval results never influence the gate.

```mermaid
flowchart TD
  L["lint verdict: pass, warn, block"] --> G{"gateVerdict"}
  S["security verdict: pass, warn, block, error"] --> G
  G -->|"lint block, or security block or error"| B["block: gate job fails"]
  G -->|"lint warn or security warn"| W["warn: gate passes"]
  G -->|"otherwise"| P["pass"]
```

The `gate` job in `.github/workflows/skill-check.yml` enforces the same rule from job results rather than from the JSON. It fails when the detect step failed, when the PR comes from a fork (`same_repo` is not `true`, because forks get no secrets for the model steps), when `lint` is not `success`, or when `security` is not `success`. A PR that changes no skills passes. A `warn` never fails a job. In practice the two views agree, because `lint-skill.mjs` and `security-review.mjs` both exit non-zero on the blocking values.

In the PR comment, the table shows the lint verdict, the security verdict (or "– (pominięte)" when security did not run), and the gate as `zablokowany` (blocked) or `przepuszczony` (passed).

## Review verdicts (app-check)

`scripts/agent-review.mjs` runs one review per changed plan (`--kind plan`, skill `rez-plan-review`) or one review of the diff (`--kind impl`, skill `rez-implementation-review`). The model's structured output must match `schemas/review-verdict.json`:

- `verdict` is `approve`, `changes`, or `reject`. The schema describes `approve` as ready, `changes` as changes needed, and `reject` as reject.
- `findings` holds up to 15 items, each with `severity` (`critical`, `major`, or `minor`), an optional `where` (file and line, or a plan section), and an `issue` that combines the problem and the suggested fix.

The script adds `error` when the model returns no structured verdict, and it computes `findingsBySeverity` from the findings. The skill files use a different vocabulary in the Markdown they write to `.plans/`. `rez-plan-review` writes `Verdict: ready | changes needed`, and `rez-implementation-review` writes `Verdict: approve | changes needed | reject`. Those strings belong to the human-facing review file. The CI record uses the schema values above, so `ready` maps to `approve` and `changes needed` maps to `changes`. The plan skill defines the rule: the verdict is "changes needed" when there is at least one `critical` or `major` finding.

`app-report.mjs` renders these verdicts in Polish (`zatwierdź`, `do poprawy`, `odrzuć`, `błąd`). Reviews never gate app-check. The `report` job in `.github/workflows/app-check.yml` posts the comment and the metrics regardless of the verdicts, and only the build result is shown alongside them. Treat a `changes` or `reject` as advice to the author and a signal for human review, not as a merge block.

## Judge verdict and eval scoring

Eval (`scripts/run-eval.mjs`) runs each case from `evals/cases.yaml` twice: once as `candidate` (the PR's version of the skill) and once as the reference. The reference is `baseline` (the version on the PR's base branch) when the skill already exists, and `without` (no skill at all) for a new skill. Each variant gets a deterministic score and a rubric score:

- **Checks:** each check in the case (`contains`, `not_contains`, `regex`, `max_chars`) passes or fails. `checksPassed` counts the passes.
- **Rubric:** the judge (`prompts/judge.md`, model `EVAL_JUDGE_MODEL`, default `claude-haiku-5-5`) scores each rubric criterion from 0 to 2 for each answer. The answers are presented as A and B in random order, so the judge does not know which one is the candidate. The output conforms to `schemas/judge-verdict.json`: arrays `A` and `B`, each item with a `criterion` number, `points` from 0 to 2, and a short `reason`. The script clamps each point value to the 0–2 range and sums them into `rubricPoints`. `rubricMax` is twice the number of criteria.
- **Variant score:** `score = checksPassed + rubricPoints`. The maximum per case is `checksTotal + rubricMax`.

Only cases with status `ok` enter the totals. A candidate that did not invoke the skill is `skill_not_invoked`, which is excluded from the totals and flagged in the comment. An `error` case or a `skipped_budget` case is also excluded. The summary sums the scores over the `ok` cases, giving `scoreCandidate`, `scoreReference`, and `scoreMax`. The comment compares the two: a positive difference is reported as an improvement, zero as no change, and a negative difference as a regression. The comment also notes that differences of one or two points may be noise, because each variant runs once.

Eval has its own cost controls. `EVAL_CASE_BUDGET_USD` (default 0.5) caps each variant run, `EVAL_BUDGET_USD` (default 2) caps the whole eval, and the judge is capped at 0.2 per call. Cases that exceed the total budget are marked `skipped_budget`, and `budgetExceeded` is set.

## metrics.json (schemaVersion 2)

`schemas/metrics.json` is the contract for one record per workflow run. It is written by `report.mjs` (kind `skill-check`) or `app-report.mjs` (kind `app-check`) and is consumed by `to-langfuse.mjs`. Its shape:

- `schemaVersion` is the constant `2`.
- `run` holds `id` (the `GITHUB_RUN_ID`, or a `local-` identifier), `kind` (`skill-check` or `app-check`), `attempt`, `repository`, `pr`, `headSha`, `actor`, `author`, `startedAt`, and, for skill-check, `evalRequested`.
- `skills` (skill-check only) lists each skill with `name`, `gateVerdict`, `lint` (`verdict` and finding count), `security` (verdict, finding count, distinct categories, `costUsd`, `durationMs`, `model`), and `eval` (mode, `casesChanged`, models, cost, budget flag, the three score fields, per-variant costs, and per-case results without check details or judge reasons).
- `reviews` (app-check only) lists each review with `kind`, `skill`, `ticket`, `verdict`, finding count, `findingsBySeverity`, model, cost, duration, turns, and token counts.
- `build` (app-check only) records `result`.
- `totals` holds `costUsd` (rounded to four decimals) and `modelCalls`.

`totals.costUsd` in skill-check is the sum of each skill's security cost and eval cost, where the eval cost includes the judge. In app-check it is the sum of review costs. `modelCalls` is an estimate, not an exact count. In skill-check, each skill contributes one call when security ran, and each non-skipped eval case contributes two calls (candidate and reference) plus one more when the judge cost is recorded. In app-check it equals the number of reviews, and the build is not counted.

Privacy is part of the contract. `app-report.mjs` deliberately omits review summaries and finding text from `metrics.json`, keeping only counts and severities, because findings can quote PR code. `report.mjs` removes check details and judge reasons from eval cases, keeps only category names for security findings, and keeps only counts for lint findings. Tests assert that sentinel strings from findings do not appear in `metrics.json`.

## How the record reaches Langfuse

`to-langfuse.mjs` converts one metrics file into one OTLP trace. The root span's `output` contains the build result, each skill's gate and eval scores, each review's verdict and finding count, and the total cost. Each model call becomes a generation observation with its model, token usage, and cost. The trace ID is a deterministic hash of the repository, kind, run ID, and attempt, so the same run always maps to the same trace. When a PR closes, `--pr-closed` writes a `merged` boolean score onto every trace for that PR's runs. The score ID is also deterministic, so re-scoring overwrites rather than duplicates. Without `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` the script does nothing and exits successfully, and any send error becomes a workflow warning rather than a failure. See [Langfuse tracing](../integrations/langfuse-tracing.md) for the integration.

## Invariants and failure modes

- A security run that returns no parseable verdict is recorded as `error`, and the gate treats `error` like `block`. A skill whose security result is absent from the report is not counted by the gate calculation, so the `gate` job's requirement that the `security` job succeed is what keeps an unevaluated skill from passing.
- A review that returns no structured verdict is recorded as `error`. The app-check comment shows it as `błąd`, and it does not affect the gate.
- An eval case whose candidate did not invoke the skill is excluded from the score totals. A low `scoreCandidate` can therefore come from a case that ran and failed, not from an excluded case.
- Eval scores are not comparable across runs with different `scoreMax`, because `scoreMax` depends on the number and shape of `ok` cases.
- Verdicts are produced by models for security and review, so the deterministic lint verdict is the only one that should be treated as reproducible.

## Tests that cover this vocabulary

- `test/lint.test.mjs` checks that a `block` lint verdict produces `gateVerdict` `block`, that the comment shows the "nie poprawia" wording when the candidate does not beat the reference, that the before/after columns appear, and that `metrics.json` has `schemaVersion` 2 and no raw judge text.
- `test/ci-scripts.test.mjs` checks that `app-report.mjs` writes `run.kind` `app-check`, counts findings without their text, and escapes unsafe content in the comment. It also checks that `to-langfuse.mjs` sends one trace with the expected generations and a deterministic trace ID, and that it does nothing without keys.
- `test/ci-scripts.test.mjs` also covers `run-eval.mjs` in baseline mode with the `@diff` output, which exercises the candidate and reference variants end to end.

## Related pages

- [CI scripts toolchain](../architecture/ci-scripts-toolchain.md) describes the scripts that produce these records.
- [Skill check pipeline](../operations/skill-check-pipeline.md) and [App check pipeline](../operations/app-check-pipeline.md) show where each verdict is produced in the workflows.
- [Planning and review skills](../skills/planning-and-review-skills.md) describes the review skills whose output the review verdicts come from.
- [Langfuse tracing](../integrations/langfuse-tracing.md) describes how `metrics.json` becomes a trace.
