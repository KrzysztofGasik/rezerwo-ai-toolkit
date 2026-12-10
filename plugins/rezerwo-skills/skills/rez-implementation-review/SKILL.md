---
name: rez-implementation-review
description: Reviews a ticket implementation based on the diff, the plan in .plans/<TICKET>.md and the ticket; gives a verdict and saves findings to .plans/<TICKET>-impl-review.md. Use when the user asks for an implementation or code review ("zrób review implementacji", "sprawdź kod do REZ-101", "review this PR").
allowed-tools: Read, Grep, Glob, Write
---

# Implementation review

Write the review in English. Judge the change the way an experienced reviewer on the team would:
first whether it does what the plan and the ticket require, then how it is written.

## Where to get the changes

You have no shell and cannot run git. Work only with files.

1. Diff: the file the user named, otherwise `changes.diff` in the repository root. Read all of it.
2. Plan: `.plans/<ID>.md`. If the diff adds or changes it, use that version.
3. Ticket: Glob `**/<ID>.md` outside `.plans/`. Read the acceptance criteria (K1, K2, …) from the
   ticket or from the criteria file it points to (e.g. `kryteria/`).

If the diff or the plan is missing, do not ask the user to run commands. Reply with the exact
path you looked for (e.g. "`changes.diff` not found in the repository root") and stop.
A missing ticket is not blocking: use the criteria listed in the plan and say so in the summary.

## Plan conformance (check first)

1. List the plan's steps, its "Files to change" and every acceptance criterion / row of its
   test table.
2. For every changed file and hunk: which plan step does it implement? A change in a file that
   is not in the plan, or a behaviour change no step asks for, is a finding (at least `major`
   if it changes behaviour, e.g. different rounding).
3. For every plan step: is it implemented, and does the code do exactly what the step says?
   Read the conditions literally – filters, statuses, flags, boundaries. Code that contradicts
   the plan or a criterion (e.g. counts bookings the plan excludes, gives a refund the plan
   forbids) is a finding.
4. For every acceptance criterion: is there a test in the diff that checks it? A criterion
   without a test is a `major` finding; name the criterion.

## What to look at (second pass)

- Readability: variable and function names, function length, nesting.
- Code duplication.
- Consistency with the style of the rest of the file and the project.
- Comments: do they explain "why" rather than "what".
- Error handling and messages.

## Severity

- `critical` – a bug that will reach users (wrong money, wrong data, broken flow);
- `major` – must be fixed before merge: behaviour that violates an acceptance criterion or the
  plan, a change outside the plan's scope, a criterion without a test;
- `minor` – suggestion.

## Verdict

- `approve` – only `minor` findings or none.
- `changes needed` – at least one `critical` or `major` finding.
- `reject` – the approach is wrong and needs a new plan.

Never `approve` when any acceptance criterion is violated or untested.

## File format

```
# Implementation review: <ID>

Verdict: approve | changes needed | reject

## Plan conformance
| Criterion / step | Implemented as planned | Test |
|---|---|---|
| K1 – ... | yes / no – why | yes / missing |

## Findings
- [critical|major|minor] `file:line` – problem and suggested fix

## Summary
2–3 sentences.
```

Save the result to `.plans/<ID>-impl-review.md` and reply with the verdict and the number of findings.
