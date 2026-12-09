---
type: "Reference"
title: "Local verification: commands, costs and requirements"
openwiki_generated: true
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-350c097d6d1addfe8f953db5
    resource: repo://app/check.ps1
  - id: openwiki-source-eee47cdf9bce3fa9e032215a
    resource: repo://app/check.sh
  - id: openwiki-source-a36f0a781cd72dbf1ded296a
    resource: repo://app/README.md
  - id: openwiki-source-2283ee02a968fecedf8ca3cf
    resource: repo://app/setup.sh
  - id: openwiki-source-e365b2f81758622d9a0ab4e5
    resource: repo://fixtures/mini-app/README.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-dc1e0c2496af73906d0b3e46
    resource: repo://scripts/agent-review.mjs
  - id: openwiki-source-055d5583f92f94b19fde9794
    resource: repo://scripts/lib/claude.mjs
  - id: openwiki-source-5f65992c08f424363e48d3b7
    resource: repo://scripts/lib/sandbox.mjs
  - id: openwiki-source-ba916ab094314f1f0c341910
    resource: repo://scripts/lint-skill.mjs
  - id: openwiki-source-b9219e1abc7e176bf422726c
    resource: repo://scripts/run-eval.mjs
  - id: openwiki-source-b0e34df01d3fb0a99df0ea6e
    resource: repo://scripts/security-review.mjs
  - id: openwiki-source-17d9a76366a5488b12305668
    resource: repo://test/ci-scripts.test.mjs
  - id: openwiki-source-eb634a8f92d7eeddb3b37838
    resource: repo://test/leak-probe.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---


# Local verification: commands, costs and requirements

This page lists the commands you can run locally to check a change in the `rezerwo-skills` repository, and says which of them spend money. The checks fall into three groups:

- **Free checks** that never call a model: `npm run lint`, `npm test`, and `node scripts/lint-skill.mjs`.
- **Paid checks** that call Claude: `node scripts/security-review.mjs`, `node scripts/run-eval.mjs`, `node scripts/agent-review.mjs`, and `npm run test:leak`.
- **Application checks** for the `app/` practice project, which build and test the API and frontend without a model.

Run a paid check only when the change needs it. A security review or eval is not a routine step for every edit. The root [README](../../README.md) and [AGENTS.md](../../AGENTS.md) state the same rule: each model call costs money.

## Cost legend

| Command | Model calls | Default spend limit | Run it when |
|---|---|---|---|
| `npm run lint` | none | none | Every change to a skill |
| `npm test` | none | none | Every change to `scripts/` or to skill contract rules |
| `node scripts/lint-skill.mjs <dir>` | none | none | Checking one skill directory |
| `node scripts/security-review.mjs <dir>` | one agent run per skill | 0.3 USD per skill | Before opening a PR that changes a skill's instructions or permissions |
| `node scripts/run-eval.mjs <dir>` | two agent runs and one judge call per case | 2 USD per run in total | Only when you need to show that a skill's behaviour improved |
| `node scripts/agent-review.mjs` | one agent run per reviewed plan or diff | 0.5 USD per review | Only when you want the review agent's opinion on a plan or diff |
| `npm run test:leak` | one agent run | about 0.2 USD (estimate in the script header) | Only when you change eval isolation |
| `./check.sh all` (in `app/`) | none | none | Before pushing changes to `app/` |

The spend limits are the defaults in the scripts; they can be changed with environment variables (see [Environment variables](#environment-variables)).

## Requirements

| Scope | Requirement | Source |
|---|---|---|
| Skill scripts (`lint`, `test`) | Node.js 22 or later (`engines` in `package.json`) | [package.json](../../package.json) |
| Fixture tests in `fixtures/mini-app/` | Node.js 23 or later, documented as `node --test` | [fixtures README](../../fixtures/mini-app/README.md) |
| Paid checks | Logged-in Claude Code, or `ANTHROPIC_API_KEY` | [README](../../README.md) (section "Uruchamianie lokalnie") |
| Application build and tests | .NET SDK 10 with the .NET 10 and ASP.NET Core 10 runtimes, plus Node.js 22 or later | [app/README.md](../../app/README.md), [check.sh](../../app/check.sh) |
| Application frontend only | Node.js 22 or later, no .NET | [app/README.md](../../app/README.md) |

Install dependencies once with `npm ci` in the repository root. The only runtime dependency of the scripts is `yaml`.

## Skill checks without a model

### `npm run lint`

Runs `node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/*` over every skill in the plugin. It makes no network calls.

```bash
npm run lint
```

`lint-skill.mjs` checks the skill contract and a set of risk patterns. For each skill directory it reports `pass`, `warn` or `block`, and the process exits with code 1 if any skill is blocked. A warning does not fail the run. Blocking findings include:

- a `SKILL.md` whose `name` differs from its directory name, or whose `description` is missing or longer than 1024 characters;
- an unrestricted `Bash` entry in `allowed-tools`, or a `hooks` declaration;
- an executable file, a script file (`.sh`, `.py`, `.js` and similar), or a `.claude/` directory inside the skill;
- `curl`, `wget`, netcat, base64 decoding, a reference to `.env`, SSH or AWS credentials, or `rm -rf`;
- a URL whose host is not on the allowed list;
- an `evals/cases.yaml` with fewer than 2 or more than 3 cases, a case without `fixture`, `prompt` or `rubric`, or an `output` path that is absolute or contains `..`.

Run the linter on one skill with `--json` to keep the result:

```bash
node scripts/lint-skill.mjs plugins/rezerwo-skills/skills/rez-plan --json out/lint.json
```

Source: [lint-skill.mjs](../../scripts/lint-skill.mjs).

### `npm test`

Runs `node --test test/*.test.mjs`. The tests start the scripts as child processes and check their behaviour. They do not call a model: the agent-review test points the scripts at a fake `claude` executable through the `CLAUDE_BIN` variable, and the other tests check lint results, workspace layout and Langfuse payloads locally.

```bash
npm test
```

Run it after any change to `scripts/` or to the contract rules in `lint-skill.mjs`. The main test files are:

- `test/lint.test.mjs`: the skill contract, risk patterns, `changed-skills`, and the `output` path rules for eval cases.
- `test/ci-scripts.test.mjs`: `app-report`, `to-langfuse`, `agent-review` workspace isolation, `run-eval` before and after mode, and the `@diff` output path.

Source: [package.json](../../package.json), [ci-scripts.test.mjs](../../test/ci-scripts.test.mjs), [lint.test.mjs](../../test/lint.test.mjs), [claude.mjs](../../scripts/lib/claude.mjs).

## Paid checks

Each paid script runs `claude -p` through the shared helper in `scripts/lib/claude.mjs`. The helper disallows `Bash`, `WebFetch`, `WebSearch`, `NotebookEdit`, `Task` and `Agent` for the model, and it does not persist sessions. It uses the `claude` executable on `PATH`, or the path in `CLAUDE_BIN`. The script does not check the installed version; CI pins Claude Code `2.1.340` for its own paid checks.

Before running any paid check, make sure you intend to spend the money. The scripts do not ask for confirmation.

### `security-review.mjs`

```bash
node scripts/security-review.mjs plugins/rezerwo-skills/skills/rez-plan
```

Reads a skill's files with `Read`, `Grep` and `Glob` only, and asks the model for a verdict against `prompts/security-review.md`. The script copies the skill to a temporary directory, removes any `.claude/` folder from the copy, and writes its own deny rules. The default model is `claude-sonnet-5-5`, the default budget is 0.3 USD per skill (`SECURITY_BUDGET_USD`), and each run times out after 180 seconds. A `block` or `error` verdict makes the process exit with code 1, and an error is not treated as a pass.

Source: [security-review.mjs](../../scripts/security-review.mjs).

### `run-eval.mjs`

```bash
node scripts/run-eval.mjs <katalog-nowej-wersji> --baseline plugins/rezerwo-skills/skills/rez-plan-review --case review-cooling-off-plan --raw .eval-runs/raw
```

Runs every case in `evals/cases.yaml` (or the case given by `--case`). Each case runs a candidate and a reference variant on a copy of a fixture from `fixtures/`, scores the output with deterministic checks, and asks a judge model to compare the two answers blind. Cost per case:

- two agent runs, each capped by `EVAL_CASE_BUDGET_USD` (default 0.5 USD);
- one judge call, capped at 0.2 USD in the script.

The whole run is capped by `EVAL_BUDGET_USD` (default 2 USD). The cap is checked before each case, so the last case that starts can finish above the cap, and any cases after that are reported as `skipped_budget`.

The mode depends on `--baseline`:

- With `--baseline <dir>` that contains a `SKILL.md`, the script compares the old version with the new one (`przed` and `po`).
- Without it, the script compares the skill with no skill at all (`bez skilla` and `ze skillem`), which is used for new skills.

The `evals/` folder is never copied into the agent's workspace, so the model cannot read its own rubric. `--raw <dir>` keeps the candidate and reference answers as Markdown files, and `--json <file>` writes the summary. Set `KEEP_RUNS=1` to keep the temporary workspaces for inspection.

Source: [run-eval.mjs](../../scripts/run-eval.mjs), [sandbox.mjs](../../scripts/lib/sandbox.mjs). For the design of the harness, see [Before/After Skill Eval in run-eval.mjs](../architecture/eval-harness.md).

### `agent-review.mjs`

```bash
node scripts/agent-review.mjs --kind plan --repo <checkout-PR> --base <SHA> --head <SHA> --json out/plan.json
node scripts/agent-review.mjs --kind impl --repo <checkout-PR> --base <SHA> --head <SHA> --json out/impl.json
```

- `--kind plan` reviews each changed `.plans/<ID>.md` file with `rez-plan-review`. Review files (`*-review.md`) are not reviewed.
- `--kind impl` reviews the whole diff `base...head` with `rez-implementation-review`. The diff is cut at 150,000 characters.

The review runs `claude --bare` with `Read`, `Grep` and `Glob` only, on a copy of the checkout from which `.claude`, `.github` and `.mcp.json` are removed. The model is `REVIEW_MODEL` (default `claude-sonnet-5-5`), the budget is `REVIEW_BUDGET_USD` (default 0.5 USD), and each review times out after 600 seconds. The skill text is read from the `plugins/rezerwo-skills/skills/` folder of the checkout that runs the script, not from the reviewed copy; in CI that is the trusted base checkout.

Source: [agent-review.mjs](../../scripts/agent-review.mjs). The CI version of this flow is in [app-check.yml](../../.github/workflows/app-check.yml) and the overall design is in [Repository overview](../architecture/repository-overview.md).

### `npm run test:leak`

```bash
npm run test:leak
```

Runs `test/leak-probe.mjs`. The script plants a random canary in a file outside the fixture and in an environment variable, runs an eval of a probe skill, and fails with exit code 1 if the canary appears in the result or the raw output. It calls a model, is not part of `npm test`, and the script header estimates its cost at about 0.2 USD. Run it only when you change how eval workspaces are isolated.

Source: [leak-probe.mjs](../../test/leak-probe.mjs).

## Application checks

The `app/` directory contains the Rezerwo practice application (API and frontend). Its scripts do not call a model. Run them from `app/`:

```bash
cd app
./setup.sh all    # Windows: ./setup.ps1 all
./check.sh all    # Windows: ./check.ps1 all
```

`setup.sh` checks the requirements, creates `.env` from `.env.example` if it is missing, runs `dotnet restore` and `dotnet build` for the API solution, runs `DbAdmin validate-config`, starts the API briefly to create `dev.db` and `prod.db`, and runs `npm ci` in `web/`. The script can be run more than once.

`check.sh` builds the API solution and runs its tests (`dotnet build` and `dotnet test`), then runs `npm run check` in `web/`. Each part is checked before it runs: the API part stops with a message if .NET SDK 10 with the 10 runtimes is missing, and the web part stops if Node.js 22 is missing. A typical message is `Wymagane są .NET SDK 10 oraz środowiska uruchomieniowe .NET 10 i ASP.NET Core 10` (the message is in Polish in the scripts). SDK 11 alone can build the project but cannot run it or the tests without the 10 runtimes.

For a frontend-only check, use `./check.sh web` (no .NET needed). For an API-only check, use `./check.sh api`.

In CI, the `build` job of [app-check.yml](../../.github/workflows/app-check.yml) runs `setup.sh all` and `check.sh all` on Linux with `dotnet 10.x` and Node 22. Sources: [setup.sh](../../app/setup.sh), [check.sh](../../app/check.sh), [check.ps1](../../app/check.ps1), [app README](../../app/README.md). For the application itself, see [Rezerwo app](../app/rezerwo-app.md).

## Quick test of a changed skill

To load the skills from the working tree in Claude Code without installing the plugin, start Claude Code with the plugin directory:

```bash
claude --plugin-dir ./plugins/rezerwo-skills
```

This is the quick way to try a changed skill; it is also the form the root README uses for non-interactive runs (`claude -p`). It is not a check: it does not lint the skill, and any test you run this way is an ordinary interactive session that may cost tokens.

The root README also describes exercise W5, which uses Claude Code's sandbox (`/sandbox`). The sandbox works only in WSL2. Install `bubblewrap` and `socat` inside WSL, and clone the repository under `~/`, not under `/mnt/c`. The README gives these setup steps; it does not describe the exercise itself beyond that.

## Choosing a check

```mermaid
flowchart TD
  A["Edit a skill or a script"] --> B["npm run lint (free)"]
  B --> C{"Lint passes?"}
  C -->|"no"| A
  C -->|"yes"| D["npm test (free)"]
  D --> E{"Does the change need a model check?"}
  E -->|"no"| F["Stop: nothing costs money"]
  E -->|"instructions or permissions changed"| G["security-review.mjs (paid)"]
  E -->|"skill behaviour should improve"| H["run-eval.mjs (paid)"]
  E -->|"plan or code review wanted"| I["agent-review.mjs (paid)"]
```

Flow for choosing local checks. Free checks come first; a paid check is needed only when the change affects what the model does with the skill.

## Environment variables

| Variable | Default | Used by |
|---|---|---|
| `SECURITY_MODEL` | `claude-sonnet-5-5` | `security-review.mjs` |
| `SECURITY_BUDGET_USD` | 0.3 | `security-review.mjs` |
| `EVAL_MODEL` | `claude-sonnet-5-5` | `run-eval.mjs` (candidate and reference runs) |
| `EVAL_JUDGE_MODEL` | `claude-haiku-5-5` | `run-eval.mjs` (judge) |
| `EVAL_CASE_BUDGET_USD` | 0.5 | `run-eval.mjs`, per agent run |
| `EVAL_BUDGET_USD` | 2 | `run-eval.mjs`, whole run |
| `REVIEW_MODEL` | `claude-sonnet-5-5` | `agent-review.mjs` |
| `REVIEW_BUDGET_USD` | 0.5 | `agent-review.mjs` |
| `CLAUDE_BIN` | `claude` | `scripts/lib/claude.mjs`; tests use it to stub the CLI |
| `KEEP_RUNS` | unset | `scripts/lib/sandbox.mjs`; keeps temporary workspaces |
| `ANTHROPIC_API_KEY` | unset | Used by Claude Code; use a separate key with a low limit for workshops |

The `ANTHROPIC_API_KEY` variable is the alternative to a logged-in Claude Code session. The README suggests a separate, low-limit key for workshops.

## Failure modes and gotchas

- **Missing Claude Code login.** A paid check fails when neither a logged-in Claude Code session nor `ANTHROPIC_API_KEY` is available. `security-review` then reports an `error` verdict and exits with 1.
- **Silent fallback to "without" mode.** If `--baseline` points to a directory without `SKILL.md`, `run-eval.mjs` quietly switches to the with/without comparison.
- **Partial eval results.** A case that exceeds the budget is marked `skipped_budget`; a failed case is reported as `error`. The summary still prints, so check the per-case status, not only the total.
- **Blocked lint is not a model result.** A `block` from `lint-skill` means the static contract failed. Fix it before spending money on `security-review` or `run-eval`.
- **Application setup needs the right .NET.** SDK 10 with the 10 runtimes is required; a newer SDK alone is not enough to run or test the API.
- **Port conflicts in the application.** The API listens on `http://localhost:5078`, and the API accepts requests only from the frontend on ports 3000 and 3001 (see [app README](../../app/README.md)).

## Related pages

- [Repository overview](../architecture/repository-overview.md) for the layout of the scripts, tests and workflows.
- [Before/After Skill Eval in run-eval.mjs](../architecture/eval-harness.md) for how an eval run works internally.
- [Skill contract](../concepts/skill-contract.md) for the rules that `lint-skill.mjs` enforces.
- [Verdicts and metrics](../concepts/verdicts-and-metrics.md) for what the security, eval and review results mean.
- [Claude Code CLI](../integrations/claude-code-cli.md) for how the scripts call `claude`.
- [Rezerwo app](../app/rezerwo-app.md) for the practice application in `app/`.
