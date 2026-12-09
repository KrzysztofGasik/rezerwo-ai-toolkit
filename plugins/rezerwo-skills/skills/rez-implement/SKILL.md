---
name: rez-implement
description: Implements a ticket step by step according to the plan in .plans/<TICKET>.md, together with tests. Use when the user asks to implement a plan ("zaimplementuj plan", "zrób REZ-101 według planu", "implement the plan", "write the code for this plan").
allowed-tools: Read, Grep, Glob, Write, Edit, Bash(dotnet test:*), Bash(npm test:*)
---

# Implementation from a plan

You write code according to the plan. Comments and messages follow the language used in the rest of the code.

## Steps

1. Read the plan `.plans/<ID>.md` and the ticket (Glob `**/<ID>.md` outside `.plans/`).
2. Read `AGENTS.md` in the directory you work in and follow its rules.
3. Carry out the plan steps in order. Read each file before you change it.
4. Write the tests listed in the plan's "Tests" section, in the same style as existing tests.
5. Follow the code conventions: naming, formatting, error handling.

## Rules

- Change only the files needed to carry out the plan.
- Do not change existing tests unless the plan explicitly requires it.
- Do not add new dependencies.

## Output

At the end, list the changed files with one sentence about each change.
