---
name: rez-delivery
description: Runs the whole delivery flow for one ticket – plan, plan review, implementation, implementation review – by calling the rez-* skills in order and stopping for the user's approval after the plan review. Use when the user asks to take a ticket through the whole flow ("przeprowadź REZ-101 przez cały przepływ", "zrób REZ-101 od planu do PR-a", "deliver REZ-101", "/rez-delivery REZ-101"), not for a single step.
allowed-tools: Skill, Read, Grep, Glob, Write, Edit, Bash(dotnet test:*), Bash(npm test:*), Bash(git diff:*), Bash(git status:*)
---

# Delivery flow for one ticket

You coordinate the flow. Each step is done by its own skill; you pass files between them and
report to the user. Talk to the user in the language they use; the files in `.plans/` stay in
English, as the rez-* skills write them.

## Before you start

1. Take the ticket ID from the user's message (e.g. `REZ-101`, `T-201`).
2. Find the ticket file with Glob `**/<ID>.md` outside `.plans/`. If there is no ticket, stop and say so.
3. Check what already exists in `.plans/`:
   - no `<ID>.md` → start from step 1;
   - `<ID>.md` exists but the user has not approved it → start from step 2;
   - `<ID>.md` exists and the user says the plan is approved → start from step 4.

## Steps

1. **Plan.** Run the `rez-plan` skill for the ticket. Expect `.plans/<ID>.md`.
2. **Plan review.** Run the `rez-plan-review` skill. Expect `.plans/<ID>-review.md`.
3. **Checkpoint: plan approval.** Stop here. Tell the user:
   - the plan file path and a two-sentence summary;
   - the review verdict and the number of findings per severity;
   - the question: "Approve the plan and start the implementation?"
   Do not continue in this turn. Wait for the user's answer. If they ask for changes, update the
   plan, run `rez-plan-review` again and come back to this checkpoint.
4. **Implementation.** After approval, run the `rez-implement` skill for the plan.
5. **Collect the changes.** The changes are not committed yet, so run `git diff` and
   `git status --short`, then read every new (untracked) file in full. Keep this in the
   conversation: it is the diff that steps 6 and 7 work from, so they do not have to ask the
   user for it. If you cannot run git, read the files listed in the output of step 4.
6. **Implementation review.** Run the `rez-implementation-review` skill on the changes.
   Expect `.plans/<ID>-impl-review.md`.
7. **Pull request description.** Run the `pr-description` skill and show the description.

## Rules

- Do not do a step's work yourself when a skill for it exists. If a skill is not available, say
  so and do the step following that skill's usual output format.
- Use git only to read: `git diff` and `git status`. Committing, pushing, switching branches
  and opening the pull request belong to the user.
- Keep the files in `.plans/` – they are the hand-off between steps.

## Output

At the end, list the files created or changed in each step and the verdicts of both reviews.
