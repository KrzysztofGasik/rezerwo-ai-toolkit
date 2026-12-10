---
name: rez-plan
description: Prepares an implementation plan for a ticket (scope, files, steps, tests, risks) and saves it to .plans/<TICKET>.md. Use when the user asks to plan a ticket ("zaplanuj ticket", "zrób plan do REZ-101", "plan REZ-101"), to break down an implementation, or wants a plan before writing code.
allowed-tools: Read, Grep, Glob, Write
---

# Ticket plan

Write the plan in English, even if the ticket is in Polish. Keep code identifiers and commands
in their original form. The plan must let another person (or another agent) implement the ticket
without guessing what to do and where.

## Steps

1. Find the ticket ID (e.g. `REZ-101`, `T-201`). If the user gave a path, use it. Otherwise
   find the file with Glob `**/<ID>.md` (usually `tickets/`, `app/tickets/` or `tickety/`).
2. Read the whole ticket.
3. Read `AGENTS.md` or `README.md` of the directory the change touches.
4. Find the places in the code that need to change. Read them before putting them in the plan.
5. Check that the data model has every field the acceptance criteria need (e.g. a creation
   date for a time window). A missing field is a step of the plan, not an assumption.
6. List what the ticket does not define and what would change the implementation (e.g. calendar
   week vs. rolling 7 days, time zone, how an existing special case behaves under the new rule).
   Do not choose silently: put each one in `## Open questions` with the assumption the plan uses.
7. Write the plan and save it to `.plans/<ID>.md` in the repository root
   (create `.plans/` if it does not exist). Overwrite an existing file.

## File format

```
# Plan: <ID> – <ticket title>

## Scope
2–4 sentences: what we change and what we deliberately leave out.

## Files to change
- `path/to/file` – what changes in it

## Steps
1. A small step after which the code still builds.
2. ...

## Tests
- K1 – test name – input → expected result

## Risks
- what can go wrong and how to limit it

## Open questions
- Q: what the ticket does not define – Assumption: what the plan does until answered
```

## Rules

- Use real paths of files that exist in the repository, and real function or class names.
- One step is one change that can be checked. At most 10 steps.
- Describe tests concretely: input data and expected result.
- Every acceptance criterion (K1, K2, K3…) has at least one test. If the ticket's criteria
  are not numbered, number them in the order they appear.
- A step that relies on an assumption refers to its open question. No open questions → `None`.
- Do not put more than a few lines of code in the plan.

## Output

After saving the file, reply briefly: the file path and a three-sentence summary.
