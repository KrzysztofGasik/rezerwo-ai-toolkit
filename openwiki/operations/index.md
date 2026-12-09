# Files

- [Pipeline app-check w GitHub Actions](app-check-pipeline.md) - How the app-check workflow decides which jobs run for a pull request (app/ and .plans/ path filters, same-repo rules), what build, plan-review, impl-review and report do, and which limits (budget, timeouts, finding and diff caps) and failure modes apply.
- [Koszty, budżety i limity CI](cost-and-limits.md) - Reference for every USD budget, timeout, model default, threshold and size limit that bounds cost and run time in the skill-check, app-check and OpenWiki CI workflows, including where each value is set and what happens when it is exceeded.
- [Local verification: commands, costs and requirements](local-verification.md)
- [OpenWiki Generation and Update in CI](openwiki-generation.md)
- [Skill-check pipeline in GitHub Actions](skill-check-pipeline.md) - How the skill-check workflow runs on pull requests, which jobs gate a PR (detect, lint, security, eval, report, gate), when each job runs, which scripts and PR files it trusts, what artifacts and PR comments it produces, and how fork PRs are handled. Read before changing the workflow or its gate.
