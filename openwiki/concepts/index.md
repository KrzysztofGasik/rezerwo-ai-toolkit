# Files

- [Skill contract: SKILL.md and evals/cases.yaml](skill-contract.md)
- [Trust boundaries: base-commit code, PR content as data, and secrets](trust-boundaries.md) - Explains why the CI review pipelines run scripts, prompts, and skills from the base commit, treat PR content as data, scope secrets to single model steps, and keep the review agent read-only. Read before changing any app-check or skill-check workflow.
- [Verdicts, Severity Levels, and Metrics](verdicts-and-metrics.md) - Glossary of the verdict values produced by lint, security review, agent review, judge, and eval, including how gateVerdict is derived and what the metrics.json schema (schemaVersion 2) records for skill-check and app-check runs.
