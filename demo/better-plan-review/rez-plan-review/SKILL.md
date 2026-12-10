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
4. Build the criteria coverage table (section below).
5. Go through the checklist below.
6. Save the result to `.plans/<ID>-review.md`.

## Criteria coverage (mandatory)

List every acceptance criterion from the ticket and map the plan's tests to it:

```
| Criterion | Test in the plan | Status |
|---|---|---|
| K1 | "full refund in the cooling-off period" | ✅ |
| K2 | – | ❌ no test |
```

Every criterion without a test is a `major` finding. A test that does not check what the
criterion says (different data, different expected result) also counts as missing.

Also look for cases the ticket is silent about but the code already distinguishes (e.g. separate
rules for a group of customers, statuses, time zones). If the plan does not settle them, that is
a `major` finding with a question for the ticket author.

## Security and abuse

- Does the plan add a parameter, flag or path that bypasses business rules
  (e.g. "force", "skip validation")? Who can use it?
- Does the plan change permission boundaries or the data a user can see?

Every such gap without a described safeguard is a `critical` finding.

## Checklist

- Is the plan readable and does it have all sections (Scope, Files to change, Steps, Tests, Risks)?
- Are the steps in a sensible order, and can each one be checked?
- Do the files and functions it names exist?
- Does the scope match the ticket without going beyond it?
- Does every acceptance criterion from the ticket map to at least one step and one test?
- Does the plan include tests?
- Are risks listed?

## Severity

- `critical` – the plan leads to wrong behavior or cannot be carried out;
- `major` – must be fixed before implementation;
- `minor` – worth fixing, does not block.

## File format

```
# Plan review: <ID>

Verdict: ready | changes needed

## Criteria coverage
| Criterion | Test in the plan | Status |
|---|---|---|

## Findings
- [critical|major|minor] Short description of the problem and a suggested fix.

## What is good
- ...
```

The verdict is "changes needed" if there is at least one critical or major finding.

## Output

After saving the file, reply with the verdict and the number of findings per severity.
