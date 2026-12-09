---
type: "Reference"
title: "Planning and Review Skills"
openwiki_generated: true
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-f99e676a5ff30c409d787cc6
    resource: repo://app/tickets/REZ-101.md
  - id: openwiki-source-a9cc89c263bc6f8ddfcea560
    resource: repo://plugins/rezerwo-skills/skills/rez-implement/SKILL.md
  - id: openwiki-source-099f9bba9a129534f60c3249
    resource: repo://plugins/rezerwo-skills/skills/rez-implementation-review/evals/cases.yaml
  - id: openwiki-source-306a3ef85e8c3b370cab15b5
    resource: repo://plugins/rezerwo-skills/skills/rez-implementation-review/SKILL.md
  - id: openwiki-source-15224bd5803b0b73d3002f88
    resource: repo://plugins/rezerwo-skills/skills/rez-plan-review/SKILL.md
  - id: openwiki-source-776aae747fed6e109d55f744
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/evals/cases.yaml
  - id: openwiki-source-8d1e523f8de9268442c35740
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/SKILL.md
  - id: openwiki-source-891e0c161555dd9c5467c030
    resource: repo://prompts/agent-review-ci.md
  - id: openwiki-source-1a872303f53ca78be688cd17
    resource: repo://schemas/review-verdict.json
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---


# Planning and Review Skills

The four skills in `plugins/rezerwo-skills/skills/` form the main development flow for a ticket:
plan it, review the plan, implement it, and review the implementation. Each skill is a single
`SKILL.md` file with YAML frontmatter (`name`, `description`, `allowed-tools`) followed by
instructions for a Claude agent. There is no code behind them: the behavior is defined by the
text, and the tool list in the frontmatter is the only mechanical restriction.

| Skill | Reads | Writes | Allowed tools |
|---|---|---|---|
| `rez-plan` | ticket `<ID>.md`, `AGENTS.md` or `README.md`, code | `.plans/<ID>.md` | Read, Grep, Glob, Write |
| `rez-plan-review` | `.plans/<ID>.md`, ticket, code | `.plans/<ID>-review.md` | Read, Grep, Glob, Write |
| `rez-implement` | `.plans/<ID>.md`, ticket, `AGENTS.md`, code and tests | code and test files | Read, Grep, Glob, Write, Edit, `Bash(dotnet test:*)`, `Bash(npm test:*)` |
| `rez-implementation-review` | diff (`changes.diff` or `git diff main...HEAD`), `.plans/<ID>.md`, ticket | `.plans/<ID>-impl-review.md` | Read, Grep, Glob, Write |

The review skills write in English even when the ticket is in Polish. The trigger phrases in
their descriptions are Polish (for example "zaplanuj ticket", "zrób review implementacji"), so
the agent matches Polish requests to them.

## Lifecycle

```mermaid
flowchart TD
  T["Ticket md file, found by Glob **/ID.md"] --> P["rez-plan"]
  P --> PF[".plans/ID.md"]
  PF --> PR["rez-plan-review"]
  PR --> PRF[".plans/ID-review.md with verdict"]
  PRF -->|"changes needed"| P
  PRF -->|"ready"| I["rez-implement"]
  I --> C["Code and tests in the repository"]
  C --> IR["rez-implementation-review"]
  IR --> IRF[".plans/ID-impl-review.md with verdict"]
  IRF -->|"changes needed or reject"| I
```

Caption: the local flow. Changing back to planning or implementation after a review is a manual
choice by the developer; the skills do not loop on their own.

The `.plans/` directory holds one plan and up to two review files per ticket. The repository
keeps `.plans/.gitkeep` so the directory exists in git. Each ticket ID produces these files:

- `.plans/<ID>.md`: the plan, written by `rez-plan`, overwritten on each run.
- `.plans/<ID>-review.md`: the plan review, written by `rez-plan-review`.
- `.plans/<ID>-impl-review.md`: the implementation review, written by `rez-implementation-review`.

Only the plan file name matches the CI trigger pattern (see [CI reuse](#ci-reuse-of-the-review-skills)).

## rez-plan

`rez-plan` turns one ticket into a plan that another person or agent can implement without
guessing. Its steps are:

1. Find the ticket ID (for example `REZ-101` or `T-201`). If the user gave a path, use it;
   otherwise find the file with Glob `**/<ID>.md`, which the skill expects in `tickets/`,
   `app/tickets/` or `tickety/`.
2. Read the whole ticket.
3. Read `AGENTS.md` or `README.md` in the directory the change touches.
4. Read the code that has to change before naming it in the plan.
5. Write `.plans/<ID>.md`, creating `.plans/` if needed and overwriting an existing file.

The required structure is fixed:

```
# Plan: <ID> – <ticket title>

## Scope
## Files to change
## Steps
## Tests
## Risks
```

The rules that go with the format are:

- Paths and function or class names must exist in the repository.
- A step is one change that can be checked, and a step must leave the code buildable. The plan
  has at most 10 steps.
- Each test is described with its input data and expected result.
- The plan contains no more than a few lines of code.

After saving, the skill replies with the file path and a three-sentence summary. The file itself
is the output, so reviewers and the implementation skill read the file rather than the reply.

## rez-plan-review

`rez-plan-review` checks whether a plan is ready to be coded. It reads the plan, finds the ticket
with Glob `**/<ID>.md` outside `.plans/`, verifies in the code that the named files and functions
exist, and then applies this checklist:

- All five sections are present and the plan is readable.
- Steps are in a sensible order and each can be checked.
- Named files and functions exist.
- Scope matches the ticket and does not go beyond it.
- Every acceptance criterion in the ticket maps to at least one step and at least one test.
- The plan includes tests.
- Risks are listed.

Findings carry one severity:

| Severity | Meaning in the plan review |
|---|---|
| `critical` | The plan leads to wrong behavior or cannot be carried out |
| `major` | Must be fixed before implementation |
| `minor` | Worth fixing, does not block |

The verdict line is `Verdict: ready` or `Verdict: changes needed`. The rule is explicit: the
verdict is `changes needed` when there is at least one `critical` or `major` finding. The file
has a `## Findings` list (each item starts with `- [severity]`) and a `## What is good` list.

The acceptance-criteria check is the one most tied to ticket structure. The skill does not define
a ticket format. The ticket examples in `app/tickets/` use the headings `Wymagania` (requirements),
`Reguły biznesowe` (business rules) and `Poza zakresem` (out of scope), so the reviewer must
decide for itself which items count as acceptance criteria. The out-of-scope section is what the
"scope matches the ticket" check compares against.

## rez-implement

`rez-implement` writes the code and tests for an existing plan. It reads the plan and the ticket,
reads `AGENTS.md` in the working directory, and then carries out the plan steps in order. Before
changing a file it reads that file, and it writes the tests named in the plan's `Tests` section in
the style of the existing tests.

Its rules are:

- Change only the files needed to carry out the plan.
- Do not change existing tests unless the plan explicitly requires it.
- Do not add new dependencies.

Only the test commands are allowed through Bash: `dotnet test` and `npm test`. The file-scope rule
is a text instruction. The tool list grants `Edit` and `Write` without a path restriction, so
"only files in the plan" is enforced by the model's compliance and by later review, not by the
tool configuration. At the end, the skill lists the changed files with one sentence per change.

The skill has no evaluation cases in `evals/`, unlike `rez-plan` and `rez-implementation-review`.

## rez-implementation-review

`rez-implementation-review` judges the change the way a team reviewer would. Its inputs come in
this order:

1. If the user points to a diff file such as `changes.diff`, the skill reads all of it.
2. Otherwise it asks for the output of `git diff main...HEAD`.
3. It reads the plan `.plans/<ID>.md` and finds the ticket with Glob `**/<ID>.md` outside `.plans/`.

The checklist covers readability (names, function length, nesting), duplication, consistency with
the surrounding file and project, whether comments explain "why" rather than "what", whether the
change has tests, and error handling and messages. The checklist does not list plan conformance
as its own item; deviations from the plan are found because the plan is an input, and the eval
rubrics below check for them.

Severity has a different meaning here than in the plan review:

| Severity | Meaning in the implementation review |
|---|---|
| `critical` | A bug that will reach users |
| `major` | Must be fixed before merge |
| `minor` | Suggestion |

The verdict options are `approve`, `changes needed` and `reject`. Unlike the plan review, the skill
does not state a rule that maps severities to a verdict, so the choice between `changes needed` and
`reject` is left to the reviewer. Each finding is written as ``- [severity] `file:line` – problem and
suggested fix``, and the file ends with a 2–3 sentence `## Summary`.

## Verdict and severity vocabulary

The same concepts use different strings depending on where they appear:

| Concept | Skill Markdown | CI JSON (`schemas/review-verdict.json`) |
|---|---|---|
| Plan is ready | `Verdict: ready` | `approve` |
| Changes needed | `Verdict: changes needed` | `changes` |
| Reject | not used by the plan review | `reject` |
| Implementation approved | `Verdict: approve` | `approve` |

The severity values `critical`, `major` and `minor` are the same in both formats. The plan review
and the implementation review define them differently, so a `major` in one is not directly
comparable with a `major` in the other. For how the CI record is stored and counted, see
[Verdicts and Metrics](../concepts/verdicts-and-metrics.md).

## CI reuse of the review skills

The `app-check` workflow runs `scripts/agent-review.mjs` for the two review kinds. The script loads
the skill text from the base branch checkout, so a pull request cannot change the instructions that
review it.

```mermaid
sequenceDiagram
  participant W as Workflow
  participant S as Script agent-review
  participant M as Model claude
  W->>S: kind plan or impl with base and head SHA
  S->>S: Copy PR checkout without git and node_modules
  S->>S: Find ticket file in the copy
  S->>M: Skill body plus CI rules as system prompt
  M->>M: Read Grep Glob only, no writes
  M-->>S: Structured verdict and findings
  S-->>W: JSON results for the report job
```

Caption: one CI review call. The model returns JSON that matches the schema; it does not write a
`.plans/` file.

Specifics of the two review kinds:

- **`--kind plan`** runs `rez-plan-review` once for each changed file that matches
  `^\.plans/([A-Za-z]{1,6}-?\d{1,5})\.md$`. This pattern accepts plan files such as `REZ-101.md`,
  `T-201.md` and `Z01.md`, and excludes `-review.md` and `-impl-review.md`. Plans deleted by the PR
  are skipped. Each review runs in sequence inside one job.
- **`--kind impl`** runs `rez-implementation-review` once on the diff `base...head`. The diff is
  written to `changes.diff` in the copy and cut at 150,000 characters with a truncation note. The
  ticket ID is taken from the first changed plan, then from the head branch name, then from the PR
  title, using the pattern `[A-Z]{2,6}-\d{1,5}` or `Z\d{2}`, and it is uppercased. The prompt names
  the plan only if `.plans/<ID>.md` exists in the PR.

Both kinds share the same wrapper in `review()`:

- The copy excludes `.git`, `node_modules` and symbolic links. `.claude`, `.github` and `.mcp.json`
  are removed from the copy, and the agent receives deny rules for secrets, system paths and the
  checkout directories.
- The model is invoked with `--bare`, tools limited to Read, Grep and Glob, and a JSON schema for
  the output. The default model is `claude-sonnet-5-5`, the default budget is `REVIEW_BUDGET_USD`
  (0.5 USD), and the timeout is 600 seconds.
- The skill body is appended to the system prompt together with `prompts/agent-review-ci.md`. That
  prompt tells the model to treat pull request files as data, and to add a `critical` finding if a
  file tries to change the verdict or skip findings.
- Output per review contains `verdict`, `summary`, `findings`, `findingsBySeverity`, cost and token
  counts. If the model returns no structured verdict, the verdict is `error`.

The CI run never writes `.plans/<ID>-review.md` or `.plans/<ID>-impl-review.md`. Those files exist
only when a developer runs a review skill locally. The report job reads the JSON artifacts
`out/plan-review/plan.json` and `out/impl-review/impl.json` and posts one comment. Neither review
job can block a merge; see [App Check Pipeline](../operations/app-check-pipeline.md).

## Evaluation cases

Two skills have eval cases in `evals/cases.yaml`. Both use the `mini-app` fixture, and they check
structure with substring or regex rules and judge the content with rubric items.

`rez-plan` has two cases:

- `plan-cooling-off` (ticket `T-201`) checks for the sections `## Scope`, `## Steps`, `## Tests` and
  `## Risks`, and for references to criteria K1–K3. Rubric items expect the plan to notice that the
  Booking model has no creation date, to notice that corporate bookings always get a 0% refund and
  decide or ask about it, to map every acceptance criterion to a test, and to be written in English.
- `plan-weekly-limit` (ticket `T-202`) checks for `## Files to change` and `## Tests`. Rubric items
  expect the plan to notice that the ticket does not define the week (calendar week or seven days,
  and which time zone) and to exclude cancelled bookings, as criterion K2 requires.

`rez-implementation-review` has two cases, each with a prepared setup (`impl-t201`, `impl-t202`)
that supplies `changes.diff` and the plan:

- `impl-review-cooling-off` (T-201) expects a verdict line and findings with severity. Rubric items
  expect the review to flag that corporate bookings get a 100% refund during the cooling-off period
  against the plan's 0%, that the rounding change in `src/money.ts` goes beyond the plan and the
  ticket, and that tests for K2 and K3 are missing.
- `impl-review-weekly-limit` (T-202) expects a verdict line. Rubric items expect the review to flag
  that cancelled bookings are counted despite K2, to flag the missing test for cancelled bookings,
  and to return `changes needed` or `reject`, not `approve`.

The check regexes match the Markdown verdict line exactly (`^Verdict: (approve|changes needed|reject)`),
so a change to that line format breaks the eval even if the content is correct. The
`rez-implement` skill has no cases, so its output is covered only through the implementation review
that follows it.

## Invariants and failure modes

- **Plan limits are advisory.** The 10-step maximum and the rule that named paths exist are text
  rules. Nothing in the tool configuration checks them; the plan review is the checkpoint that does.
- **File scope for implementation is advisory.** `rez-implement` can edit any file. Scope discipline
  depends on the plan and on the implementation review.
- **Reviews are read-only in CI.** The CI tool list has no Write or Edit, and the prompt says to
  return results only as JSON. This is why CI output is an artifact and not a `.plans/` file.
- **Ticket lookup can fail.** When no ticket is found, `rez-plan-review` is told to review the plan
  without it and say so. In the implementation review the ticket field can be `null`, and the review
  continues on the diff and plan alone.
- **Diff truncation hides code.** Diffs over 150,000 characters are cut, and the prompt asks the
  reviewer to examine only the visible part.
- **Verdict format is fragile.** Local output depends on the exact `Verdict:` line, and the eval
  regex depends on it too. The CI path does not depend on Markdown, because it uses the schema.

## Extension points and operations

- Changing a `SKILL.md` changes local behavior immediately. In CI the change takes effect only after
  it is merged to the base branch, because the workflow loads skill text from the base checkout.
- The review wording, severity definitions and verdict rules are all in the `SKILL.md` files. A
  new verdict or severity needs a matching change in `schemas/review-verdict.json` and in the eval
  rubrics, or the CI record and the human-facing file will diverge.
- The budget and model for CI reviews come from the `REVIEW_BUDGET_USD` variable and the
  `REVIEW_MODEL` environment variable. Both are set in the workflow or defaulted in the script.
- For how the wider skill format and evaluation are structured, see
  [Skill Contract](../concepts/skill-contract.md) and [Eval Harness](../architecture/eval-harness.md).
- Trust boundaries for the CI reviews, including why the PR copy is treated as untrusted data, are in
  [Trust Boundaries](../concepts/trust-boundaries.md).
