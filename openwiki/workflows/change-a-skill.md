---
type: "Reference"
title: "Changing a skill: from branch to eval result"
openwiki_generated: true
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-f317ee207e1653d2033c81a4
    resource: repo://CONTRIBUTING.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-ba7e5d3d8f71732d28f83746
    resource: repo://scripts/changed-skills.mjs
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
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---


# Changing a skill: from branch to eval result

This page walks through the path a skill author takes when changing an existing skill or adding a new one in this repository. It covers the branch, the edit, the free local lint, the pull request, the `skill-check` gate, the opt-in `run-eval` label, reading the resulting comment, and the next iteration. The rules themselves live in [Skill contract](../concepts/skill-contract.md); the eval internals live in [Before/After Skill Eval in run-eval.mjs](../architecture/eval-harness.md); the trust model behind the CI split is in [Trust boundaries in CI](../concepts/trust-boundaries.md). The author-facing instructions are in [CONTRIBUTING.md](../../CONTRIBUTING.md).

Two rules shape the whole loop:

- **Model calls cost money.** The security review and the eval both call a model. Lint and unit tests do not. Run the paid steps only when the change needs them.
- **Eval is information, not a merge condition.** A merge needs a green `gate` check and the review of a repository owner. The eval result is for the author and the reviewer to read.

## The author loop

```mermaid
flowchart TD
  A["Create branch in this repository"] --> B["Edit SKILL.md or evals/cases.yaml"]
  B --> C["Run lint locally: free"]
  C --> D{"Lint has no block?"}
  D -- no --> B
  D -- yes --> E["Open PR to main"]
  E --> F["skill-check: detect, lint, security review"]
  F --> G{"gate green?"}
  G -- no --> B
  G -- yes --> H["Report comment with lint and security results"]
  H --> I["Add run-eval label: costs model calls"]
  I --> J["Eval: candidate against main, or with and without skill"]
  J --> K["Report: eval section added, run-eval label removed"]
  K --> L{"Eval result acceptable?"}
  L -- no --> B
  L -- yes --> M["Owner review, then merge"]
```

Caption: the author loop. Lint and the gate are the hard checks; the eval section is read by a human before the owner reviews and merges.

## 1. Work from a branch, not a fork

Open the pull request from a branch in this repository. The workflow decides whether a PR comes from the same repository by comparing the head repository with the base repository. A fork PR gets `same_repo` set to false, so the `security` and `eval` jobs are skipped, and the `gate` check fails with a message asking you to open the PR from a branch in the repository. A PR that changes no skill passes the gate even from a fork.

```bash
git switch -c skill/<your-name>-<skill-name>
```

The reason is secrets: the model steps need `ANTHROPIC_API_KEY`, and fork PRs do not receive secrets.

## 2. Edit the skill

A skill is a directory under `plugins/rezerwo-skills/skills/<name>/` with a `SKILL.md` and an `evals/cases.yaml`. Changing a file anywhere under that directory marks the skill as changed. Changes outside skill directories, for example to `scripts/` or `CONTRIBUTING.md`, do not select any skill, so the skill jobs do nothing and the gate passes.

What the linter will check in `SKILL.md`:

- the frontmatter `name` must equal the directory name, and `description` is required, at most 1024 characters, and warned about below 40 characters;
- `allowed-tools` must not grant unrestricted `Bash`, and the skill must not declare `hooks`;
- the file must stay within 500 lines;
- the directory must not contain `.claude/`, scripts, executables, symbolic links, or hook files.

The `description` is the only text the model uses to decide to load the skill, so write it with the words a requester would use, and say both what the skill does and when to use it.

In `evals/cases.yaml`, a skill needs 2 or 3 cases. Each case needs a unique `id`, a `fixture`, a `prompt`, and a non-empty `rubric`. `output` must be `@diff` or a relative path without `..`. Check types are limited to `contains`, `not_contains`, `regex`, and `max_chars`; any other type is blocked. Keep the test data free of secrets, personal data, and company data, as [CONTRIBUTING.md](../../CONTRIBUTING.md) requires. If a case needs data the shared fixture does not have, that fixture change goes in a separate PR that needs owner review.

## 3. Lint locally (free)

Local lint runs the same `scripts/lint-skill.mjs` that CI runs. It makes no network calls and needs no key.

```bash
npm ci
node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/<skill-name>
```

The exit code is 1 when any skill gets a `block` verdict. A `warn` verdict prints a line but does not fail. Add `--json out/lint.json` to keep the result. To lint every skill, run `npm run lint`. Run `npm test` only when you change `scripts/` or the contract rules, because it exercises the scripts themselves.

Keep in mind that the local run uses the lint script from your branch. In CI the lint script comes from the base commit, so a PR that edits the linter is judged by the old rules in CI. That is deliberate: a PR cannot relax the rules that judge it.

## 4. Open the pull request

When the PR opens, or receives a new commit, the `skill-check` workflow runs in this order:

1. `detect` lists the changed skill directories and the same-repository and label state.
2. `lint` runs the linter on those directories from the PR head, using the base copy of the script.
3. `security` runs a model-based security review for each changed skill. It is read-only, has a 0.3 USD default budget per skill and a 180-second timeout, and its verdict `block` or `error` fails the job.
4. `gate` is the only required check. It fails when lint or security did not succeed, when the PR comes from a fork and changes a skill, or when `detect` failed.
5. `report` posts or updates one comment on the PR.

| Situation | Gate result |
|---|---|
| No skill directory changed | Passes |
| Changed skill from a fork | Fails with the fork message |
| Lint has a block finding | Fails |
| Security review returns block or error | Fails |
| Lint and security both succeed | Passes, even if eval has not run |

Each new push cancels the in-flight `skill-check` run for the same PR, so the comment reflects the latest commit. Note that a security `error` is treated as a failure, not a pass. A transient model failure therefore blocks the gate until you push again.

**Cost:** every push that changes a skill from the same repository runs one security review per changed skill. Push deliberately: several small pushes are several model calls.

## 5. Request an eval with the `run-eval` label

Eval runs only when the PR carries the `run-eval` label, the PR comes from the same repository, and the security job of that run has succeeded. Add the label in the GitHub UI or with the usual label tooling.

Adding a label is itself an event for the workflow. The trigger list includes `labeled`, so adding `run-eval` re-runs the whole `skill-check` workflow, including the security review. Expect one more security call per changed skill when you add the label.

What the eval job does, once per changed skill:

- If the base commit already has the skill (`trusted/<skill>/SKILL.md` exists), it compares the PR version (candidate) with the base version (reference). The result columns are labelled `Przed (main)` and `Po (PR)`.
- If the skill is new, it compares the skill with and without the skill loaded. The columns are labelled `Bez skilla` and `Ze skillem`.
- A failure in one skill only prints a warning; the other skills still run.
- The whole eval for a PR is capped by the repository variable `EVAL_BUDGET_USD`, which defaults to 2 USD. The cap is checked between cases, so one case can overshoot it.

Each case runs two agent calls, each capped at 0.5 USD by `EVAL_CASE_BUDGET_USD`, and one judge call capped at 0.20 USD, so one case can cost up to about 1.2 USD. The total cap decides how many cases run: by default, no new case starts once the eval has spent 2 USD, and the remaining cases are reported as `skipped_budget`. Long skills tend to cost more per call, so check the cost lines in the report before asking for another run.

The label is single-use. After the run the `report` job removes `run-eval` with the GitHub API, even when the eval itself failed. The label is not removed on a PR with no skill changes, because the report job does not run in that case, and nothing starts an eval from it either.

## 6. Read the report

The PR comment has three parts:

- a table with one row per changed skill: lint verdict, security verdict, and the gate outcome;
- collapsed findings for each skill, with lint findings and the security summary and quotes;
- the eval section, present only when this run or an earlier run evaluated the skill.

The eval section shows, for each case, the status, the reference score, the candidate score, the cost, and the duration. A score is the number of deterministic checks passed plus the judge's rubric points, out of checks plus 2 points per criterion. The verdict line says whether the new version improves, does not change, or worsens the score, and it reports the cost change as a percentage.

Read the section with these rules:

- **Status `ok`** means both variants ran, the candidate loaded the skill, and the judge answered. Only `ok` cases count in the totals.
- **Status `skill_not_invoked`** means the model did not load the skill for that prompt. The comment asks you to fix `description`. Until it is fixed, the score says little about the skill's content.
- **Status `error`** means an agent run failed or the judge returned no structured output. Those cases add no points.
- **Status `skipped_budget`** means the total budget was spent before the case started.
- **The `casesChanged` warning** (`⚠️ zmienione przypadki`) appears when the PR also changes `evals/cases.yaml`. Both versions were scored on the PR's cases, so a reviewer must check that the new cases are not easier.
- **One run per variant.** The footer says that differences of one or two points may be noise. Do not treat a one-point change as proof.

A rising score with a much higher cost is not automatically better. The comment shows both, so decide on the combination.

## 7. Iterate

Work through the report in this order:

1. **Lint block.** Fix the named rule. The message names the file and the line. Re-run the local lint first; it costs nothing.
2. **Security block or error.** Read the quoted finding. A real instruction-level problem (for example a command that reads secrets) needs a rewrite. A model error needs only a new push.
3. **Eval flat or worse.** Check the `skill_not_invoked` and `error` statuses before judging the content. Then check whether the case checks test what the skill adds: conventions, required format, sections, order, or limits. A skill that only restates general knowledge the model already has will not score better.
4. **Changed cases.** Do not make the cases easier to pass. Keep the case changes in a separate, clearly described commit so the reviewer can compare.

Each iteration that needs eval again means adding `run-eval` again, which costs a new eval and a new security review. Batch several changes before asking for it.

## Merge

Merging needs both of these:

- the `gate` check is green, which means lint and security passed on the latest commit;
- a repository owner has reviewed the change.

The eval section is part of the review input, not a condition. A PR with a worse eval score can still merge if the owner accepts the reason, and a PR with a better score still needs the review.

## Local paid checks

The commands below make model calls. Run them only when the change needs them.

| Command | Model calls | Use when |
|---|---|---|
| `npm run lint` | none | Every skill change |
| `npm test` | none | Changes to `scripts/` or lint rules |
| `node scripts/security-review.mjs <skill-dir>` | one agent run | Before a PR that changes instructions or permissions |
| `node scripts/run-eval.mjs <skill-dir> --baseline <base-dir>` | two agent runs and one judge per case | Only to show a behaviour change |
| `npm run test:leak` | one agent run | Only when eval isolation changes |

The security review and the eval need a logged-in Claude Code or `ANTHROPIC_API_KEY`. The scripts do not ask for confirmation before spending. See [Local verification](../operations/local-verification.md) for the full list and [Cost and limits](../operations/cost-and-limits.md) for the budgets across the pipeline.

## Related pages

- [Skill contract](../concepts/skill-contract.md) lists every lint rule for `SKILL.md` and `evals/cases.yaml`.
- [Before/After Skill Eval in run-eval.mjs](../architecture/eval-harness.md) explains how a case is run, judged, and scored.
- [Trust boundaries in CI](../concepts/trust-boundaries.md) explains why the PR's scripts are not used and why fork PRs get no secrets.
- [Local verification](../operations/local-verification.md) lists the local commands and their costs.
