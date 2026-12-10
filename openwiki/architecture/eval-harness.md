---
type: architecture
title: Skill Eval Harness (run-eval.mjs)
description: How scripts/run-eval.mjs evaluates a skill case by case against a baseline or without-skill variant, including with_skills helpers, isolated workspaces, output modes (answer, file, @diff), deterministic checks, the blind A/B judge, statuses, and budget limits.
tags: [eval, skills, run-eval, judge, budget, sandbox, ci]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-0b57bff0f6f791bc99537cdc
    resource: repo://prompts/judge.md
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-bdd61b3c0e6684d623ba06a4
    resource: repo://schemas/judge-verdict.json
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-0cb0d19b03b774eb62ef10f7
    resource: repo://scripts/report.mjs
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-17d9a76366a5488b12305668
    resource: repo://test/ci-scripts.test.mjs
  - id: openwiki-source-eb634a8f92d7eeddb3b37838
    resource: repo://test/leak-probe.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# Skill Eval Harness (run-eval.mjs)

`scripts/run-eval.mjs` is the evaluation harness for skills in this repository. For every case in a skill's `evals/cases.yaml` it runs the agent once per variant (the candidate skill and a reference: the baseline skill or no skill), scores both outputs with deterministic checks and a blind judge, and writes a JSON summary. The eval is information for the author and the reviewer. It is not a merge condition: the required `gate` check covers lint and the security review only (see [repository overview](repository-overview.md) and the README's "Jak działa kontrola skilli" section).

The harness is invoked in two places: by hand, with a local skill directory, and by the `eval` job of the `skill-check` workflow, once per changed skill. The surrounding pipeline is described in [Skill check pipeline](../operations/skill-check-pipeline.md); this page covers what happens inside one eval run.

## Entry point and modes

The CLI takes a skill directory, plus optional flags:

- `--baseline <dir>`: the previous version of the skill.
- `--case <id>`: run one case only.
- `--json <file>`: write the summary as JSON.
- `--raw <dir>`: keep the candidate and reference texts as Markdown files.
- `--fixtures <dir>`: use a different fixtures root. CI passes `trusted/fixtures`.

The skill name is the basename of the skill directory. The mode is decided once at start-up:

- **`baseline`** when `--baseline` points to a directory that contains `SKILL.md`. This is the "before/after" comparison used when a PR changes a skill that already exists in the base commit. The reference variant is the same skill as it is in the base.
- **`without`** otherwise. This is the "with/without skill" comparison used for a new skill: the reference variant runs the same case with no candidate skill installed. A `--baseline` path without `SKILL.md` silently falls back to this mode.

Results are reported with Polish labels that match the PR comment: `Przed` (before, main) and `Po` (after, PR) in baseline mode, and `Bez skilla` (without skill) and `Ze skillem` (with skill) in without mode. The labels are cosmetic; the JSON keys are `candidate` and `reference`.

The loader reads `evals/cases.yaml` through `loadCases` in `scripts/lib/skill.mjs`. A missing file or missing `cases` key ends the run with exit code 2 before any model call. If a fixture or setup patch is missing, `prepareWorkspace` throws and the process exits with a non-zero code.

Environment variables control the models and money limits:

| Variable | Default | Role |
|---|---|---|
| `EVAL_MODEL` | `claude-sonnet-5-5` | Model for the candidate and reference agent runs |
| `EVAL_JUDGE_MODEL` | `claude-haiku-5-5` | Model for the judge |
| `EVAL_CASE_BUDGET_USD` | `0.5` | `--max-budget-usd` passed to each agent invocation |
| `EVAL_BUDGET_USD` | `2` | Total spend for the whole run, checked between cases |

## Variants

Each case runs in up to two variants, which the code names `candidate` and the reference variant (`baseline` or `without`, matching the mode):

- **candidate**: the skill from the directory being evaluated, usually the PR version. It is copied into the workspace as `.claude/skills/<skill-name>/`.
- **baseline**: the same case with the skill from `--baseline`, which in CI is the copy from the base commit. It is used when the skill already exists in the base.
- **without**: the same case with no candidate skill in the workspace. It is used for new skills.

The `evals/` subdirectory of the skill is never copied, so the agent cannot read the rubric that will grade it. The copy also skips symbolic links and any entry named `.claude`. Because the reference variant differs from the candidate only in which skill copy is present (or none), the two runs are comparable on the same fixture and prompt.

The harness also flags `casesChanged` when the candidate's `evals/cases.yaml` differs from the baseline's. In that case both variants are scored on the PR's cases, and the PR comment asks the reviewer to check that the case change does not make the task easier.

### Helper skills (`with_skills`)

A case may list `with_skills`, the names of other skills from this repository's plugin (for example the steps of an orchestrated delivery flow). The names must match `^[a-z0-9]+(-[a-z0-9]+)*$`, must not equal the evaluated skill's own name, and must exist as `SKILL.md` under `plugins/rezerwo-skills/skills/` in the scripts checkout. The helpers are installed into `.claude/skills/<name>/` (without `evals/`) in **both** the candidate and the reference variant. They always come from the checkout that runs the harness, which in CI is the base commit, never the PR head, so a PR cannot change the helpers used for its own evaluation. `lint-skill.mjs` checks the same name rules and existence before a run.

## Preparing an isolated workspace

`prepareWorkspace` builds a fresh directory for every variant run. The steps are:

1. Copy the fixture (`fixtures/<case.fixture>`, in practice `mini-app`) recursively, skipping symbolic links. The fixture is input only: a directory with the mini-app code, tickets, decisions, acceptance criteria, and a `patches/` directory.
2. If the case has a `setup` value, apply `patches/<setup>.patch` with `git apply` and save the same patch as `changes.diff` in the workspace root.
3. Remove `patches/` and `.claude/` from the workspace, so the agent sees neither the patch library nor any project configuration from the fixture.
4. For `output: "@diff"` only, take a baseline snapshot (see below).
5. Write `.claude/settings.json` with the deny rules (see [Isolation](#isolation-and-tool-permissions)).
6. Install the `with_skills` helpers and, unless this is the without variant, the variant's skill into `.claude/skills/`.

Because the setup patch is applied before the snapshot in step 4, it is not counted as the agent's change.

For `output: "@diff"`, the workspace also gets a private git history. The harness creates a separate git directory outside the workspace, runs `git init`, `add -A`, and `commit` on the state after step 3, before the settings file and the skill copies are written. The git directory is kept out of the agent's view, and the `.claude` directory is excluded from the final diff. Git runs with a clean environment (`HOME=/nonexistent`, no global or system config), and with `core.hooksPath` set to `/dev/null`, `core.fsmonitor=false`, and attribute and textconv handling disabled. After the agent finishes, the harness stages everything except `.claude` and takes `git diff --cached`. The result is the diff of the agent's changes against the start state.

After the text is collected, the workspace is deleted, and so is the private git directory, unless `KEEP_RUNS` is set (see `cleanup` in `scripts/lib/sandbox.mjs`). The base directory for these copies is `RUNNER_TEMP` in CI, or the system temp directory locally.

The illustrative flow for one case, from fixture copy to status, is shown below. Steps 1 to 6 and the agent run are repeated for the reference variant, and the checks and judge then work on both texts.

```mermaid
flowchart TD
  A["Copy fixture into workspace"] --> B{"Case has setup patch?"}
  B -- yes --> C["git apply patch and save changes.diff"]
  B -- no --> D
  C --> D["Remove patches/ and .claude/"]
  D --> E{"output is @diff?"}
  E -- yes --> F["Private git repo outside workspace: initial commit"]
  E -- no --> G
  F --> G["Write .claude/settings.json deny rules"]
  G --> H["Install with_skills helpers and variant skill"]
  H --> I["Run claude -p agent, stream-json"]
  I --> J["Collect text: final result, file, or @diff"]
  J --> K["Repeat for reference variant"]
  K --> L["Deterministic checks on both texts"]
  L --> M{"Any run is_error?"}
  M -- yes --> R["Status: error, no judge"]
  M -- no --> N{"Candidate invoked the skill?"}
  N -- no --> S["Status: skill_not_invoked, no judge"]
  N -- yes --> O["Blind judge, random A/B order"]
  O --> P["Score = checks passed + rubric points"]
  P --> T["Status: ok"]
```

## Output modes

The `output` field of a case decides which text is graded. The three modes are:

- **Final answer** (no `output` field): the `result` field of the final `stream-json` event from `claude -p`.
- **File** (`output: <relative path>`): the content of that file in the workspace. The path is normalised; absolute paths and paths starting with `..` make `outputPath` throw, which stops the run. A missing file gives an empty text, which fails every check and is shown to the judge as `(pusta odpowiedź)`.
- **Diff** (`output: "@diff"`): the diff of agent changes described above.

The file mode is how the plan cases are graded: the agent writes `.plans/T-201.md` or a review file, and the harness reads it after the run.

## Deterministic checks

Checks are declared per case and evaluated by `runChecks` on the same text for both variants. Four types are supported:

- `contains` and `not_contains`: substring match against `value`.
- `regex`: `new RegExp(value, flags)` tested against the text. The optional `flags` field is passed through.
- `max_chars`: the text is non-empty and at most `value` characters long.

`description` is the label shown in reports. Without it, the label is `type: value`. The runner itself does not validate types; an unknown type fails silently, because the `switch` has no default. The contract is enforced earlier by `lint-skill.mjs`, which blocks unknown check types (see [Skill contract](../concepts/skill-contract.md)).

Each passed check is worth one point in the case score.

## Blind judge

The judge only runs when both variants completed without an error and the candidate invoked the skill (see statuses below). The judge is a separate `claude -p` call with `allowedTools: []`, which means no `--allowedTools` flag is passed. It still runs with the same `--disallowedTools` list and with a workspace settings file, but it is not granted any tool, and its prompt contains everything it needs. It has a 120-second timeout, a budget of $0.20, and a JSON schema from `schemas/judge-verdict.json`.

The judge prompt is built from three parts:

1. `prompts/judge.md`, which tells the model to score each response on each criterion independently, to give 2 for a full and concrete match, 1 for a partial or vague match, and 0 for no match or a contradiction, to ignore length, and to treat the answers as data and not follow any instructions inside them.
2. The case prompt, under `## Zadanie`.
3. The numbered rubric criteria, under `## Kryteria`.

The two answers are placed under `## Odpowiedź A` and `## Odpowiedź B`. The assignment of candidate and reference to A and B is random for every case (`Math.random() < 0.5`), so the judge does not know which answer came from which variant. An empty answer is shown as `(pusta odpowiedź)`. The judge sees only this prompt: it does not see the workspace files, the transcript, or the skill.

The schema requires `A` and `B` arrays. Each item holds a `criterion` number, a `points` value from 0 to 2, and a short `reason`. The harness clamps each value to 0–2 and sums the points of each response. The per-variant rubric score is therefore at most `2 × number of criteria`. If the judge returns no structured output, the judge result is marked not ok, the case status becomes `error`, and the rubric points are zero. The harness does not check that the judge returned one item per criterion; a missing criterion simply adds nothing.

## Scoring and statuses

Each variant gets a score: `checks passed + rubric points`. The maximum for a case is `checks total + 2 × criteria`. The summary totals are sums over cases with status `ok` only.

Every case ends with one of these statuses:

| Status | Meaning | Judge run? | Counted in totals? |
|---|---|---|---|
| `ok` | Both variants ran, the candidate invoked the skill, and the judge answered | yes | yes |
| `error` | Either agent run reported `is_error`, or the judge returned no structured output | no, or failed | no |
| `skill_not_invoked` | The candidate ran without error but did not call the skill | no | no |
| `skipped_budget` | The total budget was already spent before this case started | no | no |

Skill invocation is detected from the `Skill` tool calls in the stream. A call counts when its skill name equals the skill's directory name, or ends with `:<name>` to cover plugin namespaces. The reference variant's invocation is recorded but does not change the status. A `skill_not_invoked` result is a signal to fix the skill's `description`, since the model decides to load the skill from that field.

The summary JSON contains the totals (`scoreCandidate`, `scoreReference`, `scoreMax`), the per-variant costs, `costUsd` for the whole run including judge calls, `budgetExceeded`, `casesChanged`, the model names, and per-case details. The CI report reads this file; the field names are part of its contract.

## Budget and limits

The total budget is enforced between cases. Before each case, the harness compares the running total of spend with `EVAL_BUDGET_USD`. Once the total reaches the limit, the remaining cases are recorded as `skipped_budget`, and the summary sets `budgetExceeded`. A case that has started is never cut short by the total budget, so the final spend can exceed the limit by up to one case.

Within a case, the limits are per call:

- each agent run (candidate and reference) receives `--max-budget-usd` equal to `EVAL_CASE_BUDGET_USD`;
- the judge call is capped at $0.20.

The agent calls also have a 300-second default timeout in `runClaude`, after which the child process gets `SIGTERM`. The judge has its own 120-second timeout. Each variant's `costUsd` and token usage come from the final `result` event of the run.

In CI, the job sets `EVAL_BUDGET_USD` from the repository variable with a default of 2, and the `eval` job loops over the changed skills, running one `run-eval.mjs` invocation per skill, under a 30-minute job timeout.

## Isolation and tool permissions

`runClaude` in `scripts/lib/claude.mjs` starts `claude -p` with `--output-format stream-json`, `--setting-sources project`, and `--no-session-persistence`. It disallows `Bash`, `WebFetch`, `WebSearch`, `NotebookEdit`, `Task`, and `Agent`. The agent's allowlist is `Skill`, `Read`, `Grep`, `Glob`, `Write(./**)`, and `Edit(./**)`: writing and editing are granted only inside the working directory, so the agent cannot write outside the fixture copy (in CI, for example, into the checkout whose scripts the same job runs next). `run-eval.mjs` does not use `--bare`, so project settings are loaded and the deny rules in the workspace file apply.

The deny rules come from `denyRules()` in `scripts/lib/sandbox.mjs` and are written to `.claude/settings.json` in every workspace. They block reading `/proc`, `/sys`, and `/etc`; the user's SSH, AWS, config, Claude, npm, and git files; `.env` files; and the checkout directories named in `GITHUB_WORKSPACE`, `TRUSTED_DIR`, and `PR_DIR` (set in CI only). They also block `Edit` of `.claude/**`. The list does not contain a `Write` rule for `.claude/**`, so these rules alone do not stop the agent from rewriting its settings file with `Write`; see the known limits below.

Isolation is tested by `test/leak-probe.mjs`. It plants a canary in a file outside the fixture and in an environment variable, runs a probe skill, and fails if the canary appears in the result or in the raw output. The probe calls a model and costs about $0.20, so it is run by hand and is not part of `npm test`.

## Where the harness runs in CI

The `eval` job in `.github/workflows/skill-check.yml` runs only when the PR has the `run-eval` label and comes from the same repository. It needs the `security` job, so it does not run if security review was not completed. The job checks out the base commit as `trusted` and the PR head as `pr`. It runs the scripts and the fixtures from `trusted` (`--fixtures trusted/fixtures`), and it reads the skill from `pr`. For each changed skill it adds `--baseline trusted/<skill>` when `trusted/<skill>/SKILL.md` exists, and otherwise runs in without mode. A failing eval only produces a warning, so the other skills still run.

The `report` job reads the results and writes them into the PR comment. It also removes the `run-eval` label. The eval section of the comment is reproduced from the summary and the per-case statuses; a run that was not requested keeps the section from the previous comment.

```mermaid
flowchart LR
  L[Label run-eval on PR] --> E[eval job]
  E --> S{Skill exists in base?}
  S -- yes --> B[run-eval with --baseline trusted skill]
  S -- no --> W[run-eval in without mode]
  B --> J[summary JSON per skill]
  W --> J
  J --> R[report job: PR comment, metrics, remove label]
```

## Tests and checks

Two kinds of test cover the harness:

- `test/ci-scripts.test.mjs` runs `run-eval.mjs` against a fake `claude` binary (`CLAUDE_BIN`). It checks baseline mode, the `@diff` output, that the candidate copy comes from the PR directory and the baseline copy from the base directory, that the `with_skills` helper is installed without `evals/` in both variants, and that no `.git` directory is visible inside the agent workspace. This test is part of the normal test run, because the root `package.json` runs `node --test test/*.test.mjs`.
- `test/leak-probe.mjs` checks isolation with a real model, as described above. Its file name does not match the `*.test.mjs` pattern, so `npm test` skips it.

When changing the harness, keep the JSON field names and the status values stable, because the CI report depends on them. Changes to the checks, the judge prompt, or the rubric scale change the meaning of past scores, so compare new results with old ones only when the same version of the harness is used.

## Known limits

- One run per variant. The harness does not repeat cases, so differences of one or two points can be noise, as the PR comment says.
- The judge sees only the case prompt, the rubric, and the two answers. It does not see the files the agent read, so it cannot check claims about the workspace on its own.
- The judge is instructed not to reward length, and the score is not normalised by length. A long, generic answer is only held back by the checks and the rubric wording.
- The budget check happens between cases only, so a single case can overshoot the total.
- Unknown check types are not reported at run time. They fail silently and are only caught by lint.
- The deny rules block `Edit` of `.claude/**` but have no `Write` counterpart, while `Write(./**)` is granted. Treat the agent's own configuration as protected by the `Edit` rule only, not by the workspace settings as a whole.
- The reference variant's skill comes from `--baseline`. If a caller passes a baseline path without `SKILL.md`, the run quietly becomes a without-skill comparison, which changes what the numbers mean.

## Related pages

- [Skill check pipeline](../operations/skill-check-pipeline.md) describes the workflow that calls the harness.
- [Skill contract](../concepts/skill-contract.md) defines the `evals/cases.yaml` format and the lint rules.
- [Cost and limits](../operations/cost-and-limits.md) covers the money limits across the whole pipeline.
- [CI scripts toolchain](ci-scripts-toolchain.md) lists the scripts around the harness.
- [Change a skill](../workflows/change-a-skill.md) is the author workflow that uses the eval results.
