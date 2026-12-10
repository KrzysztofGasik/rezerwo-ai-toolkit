# Plan: #8 – rez-implementation-review: review plan conformance, not only style

Issue: https://github.com/ceglarzagata/rezerwo-ai-toolkit/issues/8

## Scope
Teach `rez-implementation-review` to check the diff against the plan and the ticket's acceptance criteria, not only readability and style. Make the verdict rule explicit (a violated acceptance criterion is at least `major`, so the verdict cannot be `approve`) and replace "ask for `git diff`" with a message naming the missing file, since the skill has no shell. We do not change `evals/cases.yaml`, `scripts/`, `fixtures/` or the file format headers that the eval checks rely on (`Verdict: ...`, `- [severity]`).

## Files to change
- `plugins/rezerwo-skills/skills/rez-implementation-review/SKILL.md` – new "Plan conformance" section, procedure, verdict rules, missing-input handling

## Steps
1. Create branch `skill/agata-rez-implementation-review` from `upstream/workshop-b` (done).
2. In "Where to get the changes": read the diff file the user named (default `changes.diff` in the repo root); if it does not exist, reply which file is missing (e.g. "`changes.diff` not found") and stop – do not ask the user to run git. Same for a missing plan `.plans/<ID>.md`. The plan may also arrive inside the diff (new `.plans/<ID>.md`); use it then. Find the ticket and its acceptance criteria (Glob `**/<ID>.md` outside `.plans/`, and criteria files such as `kryteria/`).
3. Add section "Plan conformance" before "What to look at", checked first:
   - build a list of plan steps and acceptance criteria (K1, K2, …) from the plan's Tests table / ticket;
   - every changed hunk maps to a plan step; a changed file not listed in the plan's "Files to change" is a finding (`major` when it changes behaviour, e.g. rounding in `src/money.ts`);
   - every plan step is implemented, and the code does what the step says (e.g. "count only confirmed bookings" → check the filter);
   - every acceptance criterion / row of the plan's test table has a test in the diff; a missing test is `major`.
4. Keep the existing "What to look at" list as a second pass (style, duplication, comments, error handling).
5. Rewrite "Severity" + add "Verdict" rules: behaviour that violates an acceptance criterion or the plan is at least `major` (`critical` if it reaches users with wrong money/data); any `critical` or `major` → verdict `changes needed` (or `reject` if the approach is wrong); `approve` only with `minor` findings or none.
6. Extend the file format: add `## Plan conformance` table (criterion / plan step → implemented? → test?) before `## Findings`; keep the `Verdict:` line and `- [severity] \`file:line\` – ...` lines unchanged.
7. Run `npm run lint`.
8. Commit, push to fork, open PR to `jploskonka/rezerwo-ai-toolkit` `workshop-b`; the facilitator adds `run-eval`.

## Tests
- `npm run lint` – passes, no `block` findings for `rez-implementation-review`.
- Eval `impl-review-cooling-off` (`setup: impl-t201`) – expected: finding that corporate bookings get 100% refund against the plan; finding that `src/money.ts` is out of plan scope; finding that tests for K2 and K3 are missing; regex checks for `Verdict:` and `- [major]` still pass.
- Eval `impl-review-weekly-limit` (`setup: impl-t202`) – expected: finding that `assertWeeklyLimit` counts cancelled bookings (no `status === "confirmed"` filter) against K2; finding that the K2 test is missing; verdict `changes needed`, not `approve`.
- Compare score and cost of both cases with the `main` version in the PR report comment.

## Risks
- Longer instructions raise cost per run. Keep the section short and the conformance table compact.
- One run per variant, so a 1–2 point difference may be noise; look at the rubric items, not only the total.
- The new `## Plan conformance` table must not break the existing regex checks – keep `Verdict:` on its own line.
- The issue mentions the `run-eval` label; per the workshop slide the facilitator adds it.
