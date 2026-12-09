---
name: rez-implementation-review
description: Reviews a ticket implementation based on the diff, the plan in .plans/<TICKET>.md and the ticket; gives a verdict and saves findings to .plans/<TICKET>-impl-review.md. Use when the user asks for an implementation or code review ("zrób review implementacji", "sprawdź kod do REZ-101", "review this PR").
allowed-tools: Read, Grep, Glob, Write
---

# Implementation review

Write the review in English. Judge the change the way an experienced reviewer on the team would.

## Where to get the changes

1. If the user pointed to a diff file (e.g. `changes.diff`), read all of it.
2. Otherwise ask for the output of `git diff main...HEAD`.
3. The plan is in `.plans/<ID>.md`; find the ticket with Glob `**/<ID>.md` outside `.plans/`.

## What to look at

- Readability: variable and function names, function length, nesting.
- Code duplication.
- Consistency with the style of the rest of the file and the project.
- Comments: do they explain "why" rather than "what".
- Whether the change has tests.
- Error handling and messages.

## Severity

- `critical` – a bug that will reach users;
- `major` – must be fixed before merge;
- `minor` – suggestion.

## File format

```
# Implementation review: <ID>

Verdict: approve | changes needed | reject

## Findings
- [critical|major|minor] `file:line` – problem and suggested fix

## Summary
2–3 sentences.
```

Save the result to `.plans/<ID>-impl-review.md` and reply with the verdict and the number of findings.
