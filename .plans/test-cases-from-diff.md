# Plan: test-cases-from-diff – New skill: manual test cases from a diff

No ticket: the scope comes from the proposal agreed in the conversation (the user repeatedly overrode an existing test-case skill with "write them here, not in the tracker, keep it short, only app code").

## Scope
Add a `test-cases-from-diff` skill that reads a branch's changes and prints a short list of manual test cases in the chat: what behaves differently, which state or variant transitions the change touches, and which unchanged neighbours sharing the modified code need a regression check. Add 2–3 eval cases on the existing `mini-app` fixture. The skill only produces text: it does not write files, post anywhere, or write automated tests. We do not change `scripts/`, `fixtures/`, workflows, `plugin.json`, or the skill list in `README.md`.

## Files to change
- `plugins/rezerwo-skills/skills/test-cases-from-diff/SKILL.md` – new; frontmatter and instructions (Polish, like `tests-from-criteria`)
- `plugins/rezerwo-skills/skills/test-cases-from-diff/evals/cases.yaml` – new; three cases

## Steps
1. Create branch `skill/<name>-test-cases-from-diff` from `main`.
2. Add `SKILL.md` frontmatter: `name: test-cases-from-diff`, `allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git merge-base:*)` (narrowed Bash, so `scripts/lint-skill.mjs` raises no `perm-bash` block). The Polish `description` says what it does and when, using the user's phrases: "przypadki testowe do zmian", "test case'y do tej gałęzi", "które ścieżki dotykają moje zmiany", "scenariusze do testów manualnych". Add a negative clause: not for acceptance criteria from a file (that is `tests-from-criteria`) and not for writing automated tests.
3. Section "Wejście": if the user names a diff file (e.g. `changes.diff`, which is how the eval provides changes), read it; otherwise use `git diff $(git merge-base HEAD origin/main)` plus uncommitted changes. If a plan or ticket for the change exists (`.plans/`, `tickety/`), read it for context only.
4. Section "Zakres": only production code paths. Skip tests, plans, docs and tooling unless the user asks. When the plan and the code disagree, the code decides and the mismatch goes to the closing note.
5. Section "Kroki": for each changed behaviour, find its entry points by tracing callers (Grep), then classify into `[zmiana]` (different result for some input), `[przejście]` (moving between states, variants or thresholds, including boundary values) and `[regresja]` (closest unchanged behaviour that runs through modified code, e.g. a shared helper).
6. Section "Format": a numbered list `N. [typ] Given … / When … / Then …` with concrete values and the `path:line` of the code that decides the outcome; at most 10 cases unless the user asks for more; then one line `Poza zakresem:` naming what was not covered and why, including plan/code mismatches. Reply only with the list and that line.
7. Add `evals/cases.yaml` with the three cases from "Tests".
8. Run `node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/test-cases-from-diff` and `npm run lint`.
9. Commit, push, open a PR to `main` (each step only after the user confirms), and read the report: score with vs without the skill, cost, and whether the skill was invoked.

## Tests
All cases: `fixture: mini-app`, final reply as output. Shared checks: regex `^\d+\. \[(zmiana|przejście|regresja)\] ` with flag `m`; regex `src/[a-z]+\.ts:\d+` (cites code); `max_chars` 4000.
- `refund-thresholds` – `setup: refund-change`, prompt "Zrób mi test case'y do zmian z changes.diff, do testów manualnych." Extra check: `contains` "[przejście]". Rubric: boundary cases around the new 12 h threshold (exactly 12 h and just below) and the 48 h edge; the 70% amount computed for a concrete price; no cases for `test/refunds.test.ts` itself.
- `cooling-off-regression` – `setup: impl-t201`, prompt "Które ścieżki dotykają moje zmiany? Chcę z tego przygotować przypadki testowe." Extra check: `contains` "[regresja]". Rubric: a regression case for the rounding change in `src/money.ts` (`Math.floor` → `Math.round`) on a refund outside the cooling-off period, with an amount that rounds differently; cases at 24 h after `createdAt` (just before and just after); mentions that existing bookings have no `createdAt`.
- `weekly-limit-plan-mismatch` – `setup: impl-t202`, prompt "Rozpisz scenariusze do testów manualnych dla tej gałęzi, zmiany są w changes.diff." Extra check: regex `Poza zakresem:`. Rubric: cases for 3rd vs 4th booking in the same ISO week and a booking in the next week (Monday UTC boundary); corporate bookings without a limit; states that cancelled bookings are counted by `assertWeeklyLimit` although the plan in the diff says they are not, instead of writing a case that assumes the plan.
- `npm run lint` – passes for all skills; `test-cases-from-diff` has no `block` findings.

## Risks
- Trigger collision with `tests-from-criteria`: both answer "przypadki testowe". Mitigation: description keyed on "zmiany / diff / gałąź" plus the negative clause; if the eval reports the skill was not invoked, adjust the description.
- The bare model already writes decent test cases. The checks target what the skill adds: fixed format and labels, a hard limit, `path:line` references, regression via shared code, and code over plan.
- `path:line` regex can pass on a wrong line number; the rubric for `cooling-off-regression` checks that the cited place actually decides the outcome.
- One run per variant, so a 1–2 point difference may be noise.
