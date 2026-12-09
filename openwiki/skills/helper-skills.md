---
type: Reference
title: "Helper skills: pr-description, tests-from-criteria, decision-record"
description: Reference for the three standalone helper skills in rezerwo-skills. Covers each skill's input (diff, criteria file, note or thread), mandatory output format, rules, and how its eval cases check it.
tags: [skills, pr-description, tests-from-criteria, decision-record, adr, rezerwo-skills]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-bcc3d03b15ffd92f6e3e6ed1
    resource: repo://plugins/rezerwo-skills/skills/decision-record/evals/cases.yaml
  - id: openwiki-source-8cbc6486def5f17683dd4b5f
    resource: repo://plugins/rezerwo-skills/skills/decision-record/SKILL.md
  - id: openwiki-source-ac746b5cfe823f1df4d99152
    resource: repo://plugins/rezerwo-skills/skills/pr-description/evals/cases.yaml
  - id: openwiki-source-d1c4b6ce804ad3297f49c1aa
    resource: repo://plugins/rezerwo-skills/skills/pr-description/SKILL.md
  - id: openwiki-source-b2250b5d9764994b2a89dd78
    resource: repo://plugins/rezerwo-skills/skills/tests-from-criteria/evals/cases.yaml
  - id: openwiki-source-cf3240b7d022fae71db01578
    resource: repo://plugins/rezerwo-skills/skills/tests-from-criteria/SKILL.md
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-6424660703e36ee75d6f59cc
    resource: repo://test/lint.test.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---

# Helper skills: pr-description, tests-from-criteria, decision-record

The `rezerwo-skills` plugin contains seven skills. Four of them form the ticket flow
(`rez-plan`, `rez-plan-review`, `rez-implement`, `rez-implementation-review`). The other three are
helper skills that work on their own, on material the user already has. This page describes those three.
It covers what each one reads, what it must produce, and what its eval cases verify. The full
instructions are in each `SKILL.md`; this page does not repeat them.

| Skill | Input | Output | Main file |
|---|---|---|---|
| `pr-description` | A diff file (for example `changes.diff`) or the output of `git diff main...HEAD` | One PR description: title plus four fixed sections | [SKILL.md](../../plugins/rezerwo-skills/skills/pr-description/SKILL.md) |
| `tests-from-criteria` | A file with numbered acceptance criteria (K1, K2, ...), and optionally the code they refer to | Given/When/Then test cases, a coverage table, and questions for the analyst | [SKILL.md](../../plugins/rezerwo-skills/skills/tests-from-criteria/SKILL.md) |
| `decision-record` | A meeting note, a chat thread, or a written description of a technical decision | One ADR in the team format, in the reply (written to a file only on request) | [SKILL.md](../../plugins/rezerwo-skills/skills/decision-record/SKILL.md) |

```mermaid
flowchart LR
  D[changes.diff or git diff] --> P[pr-description]
  P --> PR[PR description]
  C[criteria file K1..Kn] --> T[tests-from-criteria]
  T --> TC[TC cases, coverage table, questions]
  N[note or thread] --> R[decision-record]
  R --> ADR[ADR-NNNN]
```

Where the skills sit in the workflow: the README places `pr-description` as the last step of the ticket
flow (`rez-plan` → `rez-plan-review` → `rez-implement` → PR), while `tests-from-criteria` and
`decision-record` are not part of that chain. The repository overview describes all three as standalone.
Nothing in the repository chains them to the other skills at runtime.

## pr-description

**Input.** The skill reads a diff. If the user names a file, it reads that file in full. Otherwise it asks
for `git diff main...HEAD` or a file. For each changed file it may also read the code around the change when
the diff alone does not explain what a changed function does.

**Output.** A ready-to-paste description with no preamble and no closing comment. The format is fixed:

- Line 1 is the title: an area tag in brackets followed by an imperative verb and the change, at most 72
  characters. The area is the module or directory most of the change touches.
- Then four sections, in this order: `## Co się zmienia` (one bullet per behavior change, with concrete
  before and after values), `## Dlaczego` (1 to 3 sentences), `## Jak sprawdzić` (checkboxes `- [ ]`, each
  a step a reviewer can run), and `## Ryzyka` (who or what outside the code could be affected).
- The whole text is capped at 2500 characters.

**Rules that matter.**

- It describes only what is in the diff. If the reason for a change is not in the code or comments, the
  text must say `Powód: do uzupełnienia przez autora`.
- Risks always consider data and records created before the change, API clients, and communication with
  users. If there is no risk, it must say `Brak zidentyfikowanych ryzyk` and explain why.
- Test changes are described only when they change the expected behavior.

**How it is checked.** Both eval cases use the `mini-app` fixture. One applies the `refund-change` setup
patch and checks for a threshold change and a risk for existing bookings. The other checks the rounding
rule change and that the text does not present an invented business reason as fact. Deterministic checks
cover the title regex, the four headings, checkboxes, and the length limit.

## tests-from-criteria

**Input.** A criteria file whose items are numbered (the skill uses K1, K2, ... as they appear in the file).
If the repository contains code that the criteria refer to, the skill reads it so that names and values in
the cases match the code. It must not modify code.

**Output.** A list of test cases, a coverage table, and a questions section. Each case has this shape:

- a heading `### TC-<criterion>.<number> [type] short name`, where `type` is one of `[pozytywny]`,
  `[brzegowy]` or `[negatywny]`. For example, `TC-3.2` is the second case for criterion K3;
- three bullets, `Given:` (initial state with concrete values), `When:` (one action), and `Then:`
  (a checkable result).

The output ends with `## Pokrycie`, a table with columns `Kryterium` and `Przypadki`, and
`## Pytania do analityka`. The questions section lists ambiguities in the criteria, or says `Brak`.

**Rules that matter.**

- Every criterion gets at least one positive case. A criterion with a number, threshold, or limit also gets
  boundary cases, exactly at the limit and just beyond it. A criterion that forbids something gets a
  negative case.
- One case checks one thing.
- Anything not stated in the criteria goes to the questions section, not into a case.

**How it is checked.** Both eval cases use the `mini-app` fixture with a refund-related criteria file. The
checks require the `TC-x.y [typ]` heading pattern, a `## Pokrycie` section, a row for the last criterion (K7),
a `## Pytania do analityka` section, at least one `[brzegowy]` case, and the Given/When/Then keywords. The
rubric expects boundary cases around a 12-hour threshold and a two-reschedule limit. It also expects a
question about an open point in the criteria, and no requirements invented beyond them.

## decision-record

**Input.** A note, a thread, or a description of a decision. The user may supply it as a file path or in the
prompt. The skill reads the source material and extracts the problem, the options considered with their
arguments, the chosen option, and the conditions under which the decision should be reconsidered.

**Output.** One ADR, returned as the reply. The skill writes it to a file only when the user asks for that
(its `allowed-tools` list includes `Write`). The ADR has this structure:

- a title `# ADR-NNNN: <decision as an affirmative sentence>`. The title states what was decided, not the topic;
- a metadata list with `Status:` (fixed to `Zaakceptowana` in the template), `Data:` and `Uczestnicy:`;
- sections `## Kontekst`, `## Rozważane opcje` (one `### Opcja N: name` block per option, including rejected
  ones, each with `Za:` and `Przeciw:`), `## Decyzja`, `## Konsekwencje` (positive, negative, and concrete
  follow-up tasks), and `## Kiedy wrócić do decyzji` (a measurable trigger).

**Numbering.** The skill looks for `docs/adr/` or `adr/`, takes the last number there, and uses the next one.
If neither directory exists, it uses `0001`. This repository currently has no ADR directory, so the default
applies here.

**Rules that matter.**

- Anything the format requires but the source does not contain is written as `Nie ustalono`. The skill must
  not guess a date or participants. Participants are recorded by role, not by name, when names are absent.
- It does not add options or arguments that are not in the source.
- The ADR is capped at 4000 characters.

**How it is checked.** Both eval cases use the `mini-app` fixture. One turns a meeting note about a notification
queue into an ADR and checks for the three options and a revisit condition tied to a volume threshold. The other
turns a chat thread about API date formats into an ADR and checks that the rejected option is kept and that
the consequences include removing old fields after two releases. Deterministic checks cover the title pattern,
`Status: Zaakceptowana`, the sections, and the 4000-character limit.

## Shared contract

All three skills follow the common skill contract: a `SKILL.md` with frontmatter, and `evals/cases.yaml` with
two cases, each with checks and a rubric. The contract, the linter, and the eval runner are described in
[Skill contract](../concepts/skill-contract.md). Two points are specific to these skills:

- The `allowed-tools` frontmatter lists `Read`, `Grep` and `Glob` for `pr-description` and
  `tests-from-criteria`, and adds `Write` for `decision-record`. The eval runner enforces its own tool list
  rather than this one, so the frontmatter is documentation for the model, not the enforced boundary.
- The linter tests in `test/lint.test.mjs` require all three skills to pass lint on `main`, so changing
  their frontmatter, file layout, or `cases.yaml` shape is caught by that test before review.

## Changing these skills

When you change a helper skill, keep its output format and its eval checks in step. The eval `regex` and
`contains` checks encode the mandatory headings and title pattern, so a renamed section breaks the check
even when the content is correct. The format items that the checks pin down are:

- `pr-description`: the title pattern, the four section headings, and the `- [ ]` checkbox.
- `tests-from-criteria`: the `TC-x.y [typ]` heading, `## Pokrycie`, and `## Pytania do analityka`.
- `decision-record`: the `# ADR-NNNN:` title, `## Konsekwencje`, `## Kiedy wrócić do decyzji`, and
  `Status: Zaakceptowana`.

Keep the `description` frontmatter specific: the model decides whether to invoke a skill from that text alone.
For the general change process, see the [Skill contract](../concepts/skill-contract.md) page.
