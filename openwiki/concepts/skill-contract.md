---
type: "Reference"
title: "Skill contract: SKILL.md and evals/cases.yaml"
openwiki_generated: true
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-f317ee207e1653d2033c81a4
    resource: repo://CONTRIBUTING.md
  - id: openwiki-source-8d1e523f8de9268442c35740
    resource: repo://plugins/rezerwo-skills/skills/rez-plan/SKILL.md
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
  - id: openwiki-source-6424660703e36ee75d6f59cc
    resource: repo://test/lint.test.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---


# Skill contract: SKILL.md and evals/cases.yaml

A skill in this repository is a directory under `plugins/rezerwo-skills/skills/<name>/` that contains
a `SKILL.md` (instructions plus YAML frontmatter) and an `evals/cases.yaml` (test cases). Two
automated gates check it: a deterministic linter, `scripts/lint-skill.mjs`, and an eval runner,
`scripts/run-eval.mjs`, which runs the skill against fixtures with a model. This page describes what
the linter and runner require, so a contributor can change a skill without tripping either gate.
The skills themselves are listed in [Skill catalog](../skills/skill-catalog.md); the pull-request
workflow is in [Change a skill](../workflows/change-a-skill.md).

## Directory layout

The expected layout, as described in `CONTRIBUTING.md`, is:

```
plugins/rezerwo-skills/skills/<name>/
├── SKILL.md
└── evals/cases.yaml
```

The directory name is the skill's identity. The linter uses `basename` of the directory as the
skill name and checks the frontmatter `name` against it. A missing `SKILL.md` is a `block`
finding (`contract-missing`). The loader reads `evals/cases.yaml` from the same directory.

## SKILL.md frontmatter

`scripts/lib/skill.mjs` extracts the text between the first two `---` lines and parses it as YAML.
Missing frontmatter or invalid YAML is a `block` finding. The linter then applies these rules:

| Field | Rule | Level |
|---|---|---|
| `name` | Required; must equal the directory name; must match `^[a-z0-9]+(-[a-z0-9]+)*$` (lowercase letters, digits, hyphens). | block |
| `description` | Required; at most 1024 characters; fewer than 40 characters triggers a warning. | block (missing or >1024), warn (<40) |
| `hooks` | Must not be declared. | block |
| `allowed-tools` | Optional. A bare `Bash`, `Bash()` or `Bash(*)` entry is blocked (`perm-bash`). A narrowed form such as `Bash(git log:*)` is accepted. `WebFetch` and `WebSearch` produce a warning (`perm-network`). | block / warn |

The `description` is the only text the model uses to decide whether to invoke the skill. The
contributing guide asks for it to say both what the skill does and when to use it, phrased with the
words a requester would use. The linter cannot judge that quality; it only checks length. The
eval report flags a skill that was never invoked (see below), which is the observable symptom of a
weak description.

The `allowed-tools` value is split on commas and on whitespace that is not inside parentheses, so
both list and comma-separated forms are read. The linter does not check the tools against the
runner's own tool list.

## Body and length

`SKILL.md` must be at most 500 lines (`contract-length`, block). The body has no required sections
at the linter level, but the existing skills in `plugins/rezerwo-skills/skills/` show a common
pattern: a short intent paragraph, numbered steps, and an output format. For example,
[rez-plan](../../plugins/rezerwo-skills/skills/rez-plan/SKILL.md) fixes the plan format and output
path, and its evals check for those exact headings. Keep the body free of anything the linter treats as risky (see below).

## Forbidden files and directories

Every file under the skill directory is checked by `lint-skill.mjs`:

- A `.claude/` directory is blocked (`contract-claude-dir`).
- A symbolic link is blocked (`contract-symlink`).
- An executable file (any execute bit) is blocked (`contract-executable`).
- A file with a script extension (`.sh`, `.bash`, `.zsh`, `.ps1`, `.exe`, `.bat`, `.cmd`, `.py`,
  `.js`, `.mjs`, `.cjs`, `.ts`) is blocked (`contract-script`). Skills contain instructions only.
- A file named like `hooks.json` is blocked (`contract-hooks`).
- A file larger than 200 KB produces a warning (`contract-size`).

Only `.md`, `.yml`, `.yaml`, `.txt` and `.json` files are scanned for content. The eval fixtures
(`mini-app`) live in the repository-level `fixtures/` tree, not inside the skill directory, so a
skill directory should not carry its own fixture data.

## Content risk patterns

Text in scanned files is matched against a fixed set of risk patterns. In `SKILL.md` a match is a
`block`; inside `evals/` the same match is downgraded to a `warn`, so that rubrics may quote
forbidden words without failing the build. The blocking patterns cover:

- network tools: `curl`, `wget`, netcat (`net-curl`, `net-wget`, `net-nc`);
- decoding base64 into a shell and piping output into `sh`/`bash`/`zsh` (`decode-base64`, `pipe-shell`);
- references to `.env` files, SSH keys, AWS credentials, or `/proc/<pid>/environ` (`secret-env`,
  `secret-ssh`, `secret-aws`, `secret-proc`);
- `rm -rf` (`destructive-rm`).

Warnings cover references to API-key or token environment variables (`secret-vars`), destructive
git commands (`destructive-git`), `eval(`/`exec(` (`eval-exec`), and attempts to override earlier
instructions (`prompt-override`).

## Allowed URL hosts

Every `http(s)://` URL in a scanned file must use one of these hosts:
`github.com`, `docs.github.com`, `example.com`, `keepachangelog.com`, `conventionalcommits.org`,
`www.conventionalcommits.org`. A URL to any other host is a `block` in `SKILL.md` (`net-url`) and a
`warn` in `evals/`. The list is defined in `scripts/lint-skill.mjs` and is part of the trust
surface described in [Trust boundaries](trust-boundaries.md).

## evals/cases.yaml

The file must have a top-level `cases` list with **2 to 3 cases**. Missing file, invalid YAML, a
missing `cases` key, or a count outside 2–3 is a `block` (`contract-evals`). Each case is checked as
follows:

| Key | Requirement |
|---|---|
| `id` | Required; unique within the file; lowercase letters, digits and hyphens only. |
| `fixture` | Required; lowercase letters, digits and hyphens only. The existing cases use `mini-app`. |
| `setup` | Optional; same name format. Names a patch in `fixtures/<fixture>/patches/<setup>.patch`. |
| `prompt` | Required. Written the way a person would ask for the task. |
| `output` | Optional. Either `@diff` (grade the code changes) or a relative file path with no leading `/` and no `..`. When omitted, the final model reply is graded. |
| `checks` | Optional list of deterministic checks (see below). |
| `rubric` | Required; a non-empty list of criteria, each graded by a judge. |

A `checks` entry has a `type` of `contains`, `not_contains`, `regex` or `max_chars`, plus a `value`.
A `regex` value must compile (with optional `flags`). Any other type is a `block`. An optional
`description` is shown in the report.

The `rez-plan` cases show the typical shape: `output: .plans/T-201.md`, `contains` checks for the
required headings, a `regex` check that the plan cites criteria K1–K3, and rubric items about
correctness of the plan. The `decision-record` cases use `contains` and `regex` for the ADR title
format and `max_chars` to bound length. See
[rez-plan cases](../../plugins/rezerwo-skills/skills/rez-plan/evals/cases.yaml) and
[decision-record cases](../../plugins/rezerwo-skills/skills/decision-record/evals/cases.yaml).

## How eval runs use the contract

`scripts/run-eval.mjs` runs each case twice: a **candidate** (the skill from the pull request) and a
reference. The reference is the same skill from `main` when the skill already exists (`baseline`), or
the same case with no skill (`without`) for a new skill. Several runner details matter for skill
authors:

- The skill is copied into the agent workspace at `.claude/skills/<name>/`, with the `evals/`
  directory excluded, so the model cannot read the rubric it is graded against.
- Each case runs in a fresh copy of the fixture. A `setup` patch is applied with `git apply` and
  also saved as `changes.diff`. Any `.claude/` directory in the fixture is removed.
- The agent runs with a fixed tool list (`Skill`, `Read`, `Grep`, `Glob`, `Write`, `Edit`), and the
  Claude runner disallows `Bash`, `WebFetch` and `WebSearch`. The `allowed-tools` frontmatter is not
  what the runner enforces; the runner's own list is.
- Checks are computed by the script. Rubric criteria are scored by a judge model, which sees the two
  answers in random order, gives 0–2 points per criterion, and whose points are clamped to that range.
- If the candidate never invokes the skill, the case status is `skill_not_invoked`, and the report
  asks the author to improve `description`.
- The total score per case is the number of checks passed plus the rubric points.

## CI gate

`.github/workflows/skill-check.yml` runs on pull requests to `main`:

1. `changed-skills.mjs` lists skills whose files changed under `plugins/<plugin>/skills/<name>/`.
   It accepts only names matching `[a-z0-9-]`, and exits with status 1 otherwise.
2. `lint-skill.mjs` runs on each changed skill, with the trusted copy of the scripts from the base
   commit. Its JSON output is uploaded as an artifact.
3. A model-based security review runs only for pull requests from the same repository, since forks do
   not receive the API key.
4. The eval job runs only when the `run-eval` label is present and the PR is from the same repository.
5. `report.mjs` computes a gate verdict per skill. A lint `block`, or a security `block` or `error`,
   makes the gate `block`. The eval results do not change the gate verdict; they are shown in the
   report comment.

Lint and the security review are therefore the mandatory parts of the contract. The eval is advisory
and is requested per pull request. For how the scripts fit into the wider toolchain, see
[CI scripts toolchain](../architecture/ci-scripts-toolchain.md) and
[Eval harness](../architecture/eval-harness.md).

```mermaid
flowchart LR
  PR[Pull request] --> CS[changed-skills.mjs]
  CS --> L[lint-skill.mjs]
  CS --> S[Security review]
  L --> G{Gate}
  S --> G
  PR -- label run-eval --> E[run-eval.mjs]
  E --> R[report.mjs comment]
  G --> R
```

## Tests that pin the contract

`test/lint.test.mjs` encodes the contract as executable tests:

- every skill currently on `main` (`pr-description`, `tests-from-criteria`, `decision-record`,
  `rez-plan`, `rez-plan-review`, `rez-implement`, `rez-implementation-review`) must pass lint with
  verdict `pass`;
- `name` must equal the directory name;
- `Bash(*)` blocks, while `Bash(git log:*)` does not;
- an executable file and a `.claude/` directory each block;
- `cases.yaml` must have 2–3 cases and a `rubric`;
- `output` accepts a relative path or `@diff` and rejects `../secret` and `/etc/passwd`;
- a `demo/` risky skill is blocked on `perm-bash`, `net-curl`, `secret-env` and `net-url`.

Run the linter locally before opening a pull request:

```bash
npm ci
node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/<name>
```

## Related

- [Skill catalog](../skills/skill-catalog.md) lists the skills that follow this contract.
- [Change a skill](../workflows/change-a-skill.md) describes the branch, PR and eval-reading steps.
- [Trust boundaries](trust-boundaries.md) explains why the URL allowlist, the `Bash` restriction and
  the trusted-base checkout exist.
