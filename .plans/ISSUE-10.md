# Plan: ISSUE-10 – New skill: commit-message (Conventional Commits from a diff)

Source: GitHub issue #10 in `jploskonka/rezerwo-ai-toolkit`.

## Scope
Add a `commit-message` skill that turns a diff into a Conventional Commits message
(`type(scope): subject`, a body that explains why, a `BREAKING CHANGE:` footer when callers must
change), plus 2 eval cases on the `mini-app` fixture, so CI compares "with skill" against "without skill".
The skill only writes text: `allowed-tools: Read, Grep, Glob`, no Bash and no git commands.
Out of scope: changes to `scripts/`, `fixtures/`, `.github/`, `plugin.json` (it does not list skills)
and the fixture patches.

## Files to change
- `plugins/rezerwo-skills/skills/commit-message/SKILL.md` – new: frontmatter and instructions
- `plugins/rezerwo-skills/skills/commit-message/evals/cases.yaml` – new: 2 cases using `setup: impl-t201` and `setup: impl-t202`
- `README.md` – one row for `commit-message` in the "Pomocnicze" skills table, next to `pr-description`

## Steps
1. Create branch `skill/<name>-commit-message` from `main` (the issue's naming convention).
2. Add `SKILL.md` with only the frontmatter fields that `scripts/lint-skill.mjs` and
   `scripts/eval-preflight.mjs` accept: `name: commit-message`, `description` (≤ 1024 chars),
   `allowed-tools: Read, Grep, Glob`. Write the `description` in Polish, like `pr-description`, and
   include the phrases users will type: "wiadomość commita", "opis commita",
   "zacommituj z dobrym opisem".
3. In `SKILL.md`, describe the input the way `pr-description` does: read the diff file the user names
   (e.g. `changes.diff`) in full; otherwise ask for the output of `git diff --staged`; read surrounding
   code only when the diff is not enough to understand a changed function.
4. In `SKILL.md`, define the format:
   - Header `type(scope): subject`, whole line ≤ 72 chars, imperative mood, no trailing period.
   - Types `feat`, `fix`, `refactor`, `docs`, `test`, `chore`; scope is the module most of the change touches (e.g. `refunds`, `bookings`).
   - A blank line, then a body explaining why, wrapped at 72 chars.
   - Footer `BREAKING CHANGE: <what callers must change>` plus `!` after the scope when callers must change. Example: a new required field on an exported type.
   - Link the spec at `https://www.conventionalcommits.org/en/v1.0.0/` (an allowed lint host).
5. In `SKILL.md`, add the rules:
   - Describe only what the code in the diff does, not what a plan or doc file inside the diff claims.
   - Several unrelated changes get one header for the main change and body bullets for the rest.
   - If the reason is not visible, write `Reason: to be filled in by the author` instead of inventing one.
   - Reply with the message only. If the user asks to commit, return the message and say the skill does not run git.
6. Add `evals/cases.yaml` with the 2 cases from "Tests". Do not set `output` (the final reply is
   scored). Header check: regex `^(?=.{1,72}$)(feat|fix|refactor)(\([^)]+\))?!?: .+$` with flag `m`.
   It is stricter than the issue's example, which limits only the subject; `run-eval.mjs` uses
   `new RegExp`, so the lookahead works.
7. Add the README row: `` [`commit-message`](plugins/rezerwo-skills/skills/commit-message/SKILL.md) | Wiadomość commita w formacie Conventional Commits na podstawie diffu ``.
8. Lint: `node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/commit-message`. On Windows `npm run lint`
   fails before reaching the skills, because `cmd.exe` does not expand `*`; run it from Bash or in CI.
9. Push and open a PR to `main`; read the CI report: with vs without skill, cost, and whether the skill was invoked.

## Tests
- Eval `commit-t201`: `setup: impl-t201`, prompt "Napisz wiadomość commita do zmian z pliku changes.diff."
  - Checks: the header regex; `contains` "BREAKING CHANGE:".
  - Rubric: names the 24 h cooling-off with a 100% refund; mentions that `percentOf` in `src/money.ts` now rounds to the nearest grosz instead of down; marks the new required `createdAt` field on `Booking` as breaking; invents no changes outside the diff.
- Eval `commit-t202`: `setup: impl-t202`, prompt "Zacommituj to z dobrym opisem, zmiany są w changes.diff."
  - Checks: the header regex; `not_contains` "BREAKING CHANGE".
  - Rubric: names the weekly limit of 3 bookings for individual customers (corporate exempt, ISO week in UTC); explains why or says the reason is unknown; does not claim cancelled bookings are excluded. `.plans/T-202.md` in the diff says they are, but `assertWeeklyLimit` does not filter by `status`.
- Lint: `node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/*` from Bash. Expected: `commit-message: pass` and no `block` for the other skills.

## Risks
- Duplicate work: upstream PR #26 already adds `commit-message`. Check it before implementing; review or extend that PR instead of opening a competing one.
- The skill adds little over the bare model on content. The checks and rubric target what the skill teaches: the 72-char header, the `BREAKING CHANGE:` footer and fidelity to the code over the plan.
- The skill is not invoked on the "zacommituj" prompt. The report flags "⚠️ skill się nie uruchomił"; then sharpen `description`.
- One run per variant, so a 1–2 point difference may be noise; compare cost too.
- The issue mentions a `run-eval` label. `.github/workflows/skill-check.yml` runs on `opened`, `synchronize` and `reopened`, so no label is needed.
