# Plan: #10 – New skill: commit-message (Conventional Commits from a diff)

Issue: https://github.com/jploskonka/rezerwo-ai-toolkit/issues/10

## Scope
Add a `commit-message` skill that writes a Conventional Commits message from a diff, plus two eval cases on the existing `mini-app` fixture. The skill only produces text: no Bash, no git commands. We do not change `scripts/`, `fixtures/`, workflows, `plugin.json`, or the skill table in `README.md` (the issue does not ask for it).

## Files to change
- `plugins/rezerwo-skills/skills/commit-message/SKILL.md` – new; frontmatter and instructions
- `plugins/rezerwo-skills/skills/commit-message/evals/cases.yaml` – new; two cases

## Steps
1. Create branch `skill/kuba-commit-message` from `main`.
2. Add `SKILL.md` with frontmatter only the lint and `scripts/eval-preflight.mjs` accept: `name: commit-message`, `description`, `allowed-tools: Read, Grep, Glob`. The `description` (Polish, like `pr-description`) says what it does and when to use it, with the phrases "wiadomość commita", "opis commita", "zacommituj z dobrym opisem".
3. In `SKILL.md`, describe the input: read the diff file the user points to (e.g. `changes.diff`), otherwise ask for the output of `git diff --staged`; read surrounding code only when the diff is not enough.
4. In `SKILL.md`, describe the format: header `type(scope): subject`, whole line at most 72 characters; types `feat`, `fix`, `refactor`, `docs`, `test`, `chore`; scope is the main module; body explains why; footer `BREAKING CHANGE:` (with `!` in the header) when callers must change, e.g. a new required field on an exported type. Link https://www.conventionalcommits.org/en/v1.0.0/ .
5. In `SKILL.md`, add the rules: describe only what the code in the diff does, not what a plan file inside the diff says it should do; if the reason is unknown, say so instead of inventing it; reply with the message only; if asked to commit, give the message and state that the skill does not run git.
6. Add `evals/cases.yaml` with the two cases below. Both use `fixture: mini-app`, the final reply as output, a header regex `^(?=.{1,72}$)(feat|fix|refactor)(\([^)]+\))?!?: .+$` with flag `m`, and rubric items for "why, not only what" and "no changes beyond the diff". The regex is stricter than the issue's example, which limits only the subject to 72 characters.
7. Run `npm run lint`.
8. Commit, push, open a PR to `main`, and read the report comment: score with vs without the skill, cost, and whether the skill was invoked.

## Tests
- `impl-t201` – `setup: impl-t201`, prompt "Napisz wiadomość commita do zmian z pliku changes.diff." Checks: header regex; `contains` "BREAKING CHANGE:". Rubric: names the 24 h cooling-off with a 100% refund and why it exists; mentions the rounding change in `src/money.ts` (down → nearest grosz); marks the required `createdAt` field on `Booking` as breaking.
- `impl-t202` – `setup: impl-t202`, prompt "Zacommituj to z dobrym opisem, zmiany są w changes.diff." Checks: header regex; `not_contains` "BREAKING CHANGE". Rubric: names the weekly limit of 3 bookings for individual customers and why; does not claim cancelled bookings are excluded (the plan in the diff says so, but `assertWeeklyLimit` counts them).
- `npm run lint` – passes for all skills, `commit-message` has no `block` findings.

## Risks
- The skill adds little over the bare model on content. The checks and rubric target format, `BREAKING CHANGE:` and fidelity to the code.
- The skill is not invoked on the "zacommituj" prompt. If the report shows this, adjust `description`.
- One run per variant, so a 1–2 point difference may be noise.
- The issue says to add the `run-eval` label, but `.github/workflows/skill-check.yml` runs the eval automatically on opening and pushing; no label should be needed.
- `CONTRIBUTING.md` describes a fork-based PR. A branch pushed to this repository also triggers `skill-check`.
