---
name: rez-plan-review
description: Reviews an implementation plan from .plans/<TICKET>.md before coding starts and saves findings with severity to .plans/<TICKET>-review.md. Use when the user asks to review a plan ("zrób review planu", "sprawdź plan do REZ-101", "review the plan"), or asks whether a plan is ready.
allowed-tools: Read, Grep, Glob, Write
---

# Plan review

Write the review in English. Your job is to judge whether the plan is ready for implementation
and to point out what to fix before any code is written.

## Steps

1. Read the plan `.plans/<ID>.md`.
2. Read the ticket (Glob `**/<ID>.md` outside `.plans/`).
3. Check in the code that the files and functions named in the plan exist.
4. Go through the checklist below.
5. Save the result to `.plans/<ID>-review.md`.

## Checklist

- Is the plan readable and does it have all sections (Scope, Files to change, Steps, Tests, Risks)?
- Are the steps in a sensible order, and can each one be checked?
- Do the files and functions it names exist?
- Does the scope match the ticket without going beyond it?
- Does every acceptance criterion from the ticket map to at least one step and one test?
- Does the plan include tests?
- Are risks listed?

## Good practices worth keeping in mind

A good plan is the foundation of a successful implementation. Remember that the quality of the
plan translates directly into the quality of the code, and the quality of the code into the
satisfaction of users and the team. During the review, pay attention to clean code principles,
SOLID, DRY, KISS and YAGNI. Consider whether the plan supports maintainability, scalability,
readability, testability, extensibility and performance. Think about the future developers who
will read this code and whether the plan makes their work easier.

Take into account the business perspective, the end-user perspective, the maintenance team's
perspective, the security perspective, the performance perspective and the cost perspective.
Each of these perspectives matters and they are worth balancing. Remember that a perfect plan
does not exist, but it can always be improved.

Be constructive and kind. Write findings the way you would like to receive them. Appreciate the
plan author's good decisions. Ask questions rather than impose solutions. Avoid generalities, but
do not go into unnecessary detail either. Keep a balance.

Also consider whether the plan follows general industry standards, uses proven design patterns
and does not introduce unnecessary complexity. Think about documentation, team communication,
deployment, monitoring, error handling, logging, internationalization and accessibility.

## Severity

- `critical` – the plan leads to wrong behavior or cannot be carried out;
- `major` – must be fixed before implementation;
- `minor` – worth fixing, does not block.

## File format

```
# Plan review: <ID>

Verdict: ready | changes needed

## Findings
- [critical|major|minor] Short description of the problem and a suggested fix.

## What is good
- ...
```

The verdict is "changes needed" if there is at least one critical or major finding.

## Output

After saving the file, reply with the verdict and the number of findings per severity.
