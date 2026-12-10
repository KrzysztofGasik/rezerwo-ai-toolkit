# Files

- [CI Scripts Toolchain](ci-scripts-toolchain.md) - Reference for the Node 22 ESM scripts in scripts/ and scripts/lib/ that run the skill-check and app-check CI workflows, covering each script's inputs, outputs, exit codes, the shared Claude, sandbox, skill, and GitHub helpers, and the base-branch trust model.
- [Skill Eval Harness (run-eval.mjs)](eval-harness.md) - How scripts/run-eval.mjs evaluates a skill case by case against a baseline or without-skill variant, including with_skills helpers, isolated workspaces, output modes (answer, file, @diff), deterministic checks, the blind A/B judge, statuses, and budget limits.
- [Repository Layout and Area Owners](repository-overview.md) - Map of the rezerwo-skills repository (skills plugin, CI workflows and scripts, prompts and schemas, .plans artifacts, the app/ area, and the wiki), the approval rules per area, and where to look before changing each system.
