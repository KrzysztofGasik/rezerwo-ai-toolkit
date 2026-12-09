---
type: "Reference"
title: "OpenWiki Generation and Update in CI"
openwiki_generated: true
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-6d4b4e707b8d60b6ccfa3425
    resource: repo://.github/workflows/openwiki-update.yml
  - id: openwiki-source-6d3ac2bdfb0e76882a670989
    resource: repo://.github/workflows/openwiki.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-dbe2b6f2079c698a9f922357
    resource: repo://scripts/openwiki/langfuse-preload.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---


# OpenWiki Generation and Update in CI

The wiki under `openwiki/` is generated, not written by hand. Two GitHub Actions workflows run the pinned `openwiki` package (version 0.9.0 in the CI dependency manifests) against the repository and keep the generated pages current. The `openwiki` workflow reacts to merges into `main` and publishes the result to GitHub Pages. The `openwiki-update` workflow runs on a schedule and proposes its changes as a pull request. This page explains how those two paths work, which mode each one selects, what the generator reads, and where the state that makes incremental updates possible is stored.

For the other CI pipelines (skill checks, app checks, and their cost limits) see [CI and Scripts Toolchain](../architecture/ci-scripts-toolchain.md). For the overall repository layout see [Repository Layout and Area Owners](../architecture/repository-overview.md).

## Two workflows

| Workflow | Triggers | Mode | What it writes | What it publishes |
|---|---|---|---|---|
| `openwiki` (`.github/workflows/openwiki.yml`) | Push to `main` that touches `plugins/**`, `app/**`, `openwiki/INSTRUCTIONS.md`, or `scripts/openwiki/**`; manual `workflow_dispatch` with a `mode` choice | `update`, or `init` when chosen manually or when `openwiki/index.md` is missing | Commits `openwiki/`, `CLAUDE.md`, and `AGENTS.md` directly to `main` | Visualizer export to GitHub Pages |
| `openwiki-update` (`.github/workflows/openwiki-update.yml`) | Cron `0 8 * * *` (08:00 UTC daily) and manual `workflow_dispatch` | Always `openwiki code --update --print` | Opens or updates a pull request from branch `openwiki/update` | Nothing; the merged pull request is the publication step |

The two paths have different trust and review models. The push path changes `main` without review, so it is restricted to commits whose generated output is produced by CI itself. The scheduled path leaves a reviewable pull request.

## The push-to-main pipeline

```mermaid
flowchart TD
  T["Push to main or manual dispatch"] --> M{"Init requested or index missing?"}
  M -->|"yes"| I["Run openwiki with --init"]
  M -->|"no"| U["Run openwiki with --update"]
  I --> G["Generate pages with the Anthropic model"]
  U --> G
  G --> B{"Ref is refs/heads/main?"}
  B -->|"no"| S["Skip commit and deploy"]
  B -->|"yes"| C["Commit openwiki, CLAUDE.md, AGENTS.md when changed"]
  C --> P["Push to main with up to 3 rebase retries"]
  P --> E["Export visualizer and upload Pages artifact"]
  S --> E
  E --> D["Deploy job publishes to GitHub Pages on main"]
```

Caption: the `openwiki` workflow. Generation always runs; committing and deploying happen only for the `main` ref.

The `build` job first installs the workflow's own dependencies with `npm ci --prefix scripts/openwiki`, using the lock file in `scripts/openwiki/`. The generate step then selects a mode and runs the generator with `-p`. The mode rule is a small shell test: the run is `init` when the manual input is `init` or when `openwiki/index.md` does not exist; otherwise it is `update`. A push that touches only the listed paths therefore normally runs an incremental update, and a fresh checkout without `openwiki/index.md` always rebuilds from scratch. After generation the step deletes `openwiki/.run.json`, the transient run state, so it is never committed.

Manual runs have a second rule. The generate and export steps run for any ref, but the commit step is conditioned on `github.ref == 'refs/heads/main'` and the `deploy` job requires `main` as well. A run dispatched from a feature branch therefore produces a wiki and a Pages artifact for inspection, and nothing reaches the repository or the public site.

The commit step stages only `openwiki/`, `CLAUDE.md`, and `AGENTS.md`. If the staged tree equals `HEAD`, it logs that the wiki is unchanged and exits. Otherwise it commits as `github-actions[bot]` with the message `docs: deploy OpenWiki [skip ci]`, which the `[skip ci]` marker keeps from re-triggering pipelines. The push is attempted up to three times; between attempts the job fetches `main` and rebases the new commit onto it, so a concurrent merge does not lose the generated output. If all attempts fail the step exits with an error.

Because the commit step runs only after a successful generation (it has no `if: always()`), a failed push-triggered run commits nothing. Its partial pages are discarded with the runner, and the next run starts again from the last committed state.

The `deploy` job is separate from `build`. It runs only when the build succeeded and the ref is `main`, uploads the visualizer export produced by `openwiki visualize openwiki --export site`, and publishes it with GitHub Pages. The workflow header states that the repository's Pages source must be set to GitHub Actions.

Runs of this workflow share the concurrency group `openwiki` with `cancel-in-progress: false`. A new run waits for the running one instead of cancelling it, which protects a long generation whose work would otherwise be lost. The group does not include `openwiki-update`, so the two workflows are not serialized against each other.

## The scheduled update pull request

```mermaid
flowchart TD
  S["Daily cron at 08:00 UTC or manual run"] --> R["Run openwiki code --update --print"]
  R --> C["Remove openwiki/.run.json"]
  C --> P["Create or update pull request on openwiki/update"]
  P --> F{"OpenWiki step failed?"}
  F -->|"no"| O["Job succeeds"]
  F -->|"yes"| X["Job fails after the pull request exists"]
```

Caption: the `openwiki-update` workflow. The pull request is created even when generation fails, so completed pages are kept.

The workflow checks out the repository with `fetch-depth: 0`. The comment in the workflow explains why: the update diffs `HEAD` against the commit it last documented, and a shallow clone hides that commit, which would make the update run against an empty change summary. It installs `openwiki@0.9.0` globally together with optional `mermaid` and `jsdom` packages used for Mermaid validation.

The generation step is marked `continue-on-error: true`, so its failure does not stop the later steps. The following step removes `openwiki/.run.json`, and the path-listing step adds `CLAUDE.md` to the change set only when that file exists, because a missing path makes `git add` stage nothing. The pull request step then creates or updates the branch `openwiki/update` with the commit and title `docs: update OpenWiki`. Its body records the OpenWiki outcome. When the outcome is `failure`, the body explains that the pull request preserves only the pages completed before the failure and that merging it makes that progress the baseline for the next scheduled run. A final step fails the job if the OpenWiki outcome was `failure`, so the failure stays visible in the Actions history.

Unlike the push path, this path does not use the Langfuse preload. It passes `OPENWIKI_LANGSMITH_API_KEY` to the LangSmith connector, which is needed for the connector's code-mode pull to authenticate, and it optionally traces the run with `LANGSMITH_API_KEY`, `LANGCHAIN_TRACING_V2=true`, and `LANGCHAIN_PROJECT=openwiki`. The workflow comment notes that extra LangSmith workspaces need additional `OPENWIKI_LANGSMITH_API_KEY_<n>` secrets added to the env block.

The `openwiki-update` workflow declares no `concurrency` block. A scheduled run and a push-triggered run can therefore overlap, and each writes into `openwiki/`. The workflows do not coordinate this, so a reviewer should check the pull request for conflicts with a `main` that changed in the meantime.

## Mode selection and incremental update

Update mode is designed to rewrite only what changed. The generator keeps its state in files under `openwiki/`:

| File | Committed | Role |
|---|---|---|
| `openwiki/.last-update.json` | Yes | Records the command, model, `status` (`complete` or `interrupted`), language, `gitHead`, and timestamp of the last run. The next update diffs from its `gitHead`. |
| `openwiki/.page-manifest.json` | Yes | Per page: the `gitHead` and `sourceFingerprint` it was verified against, its `pageVersion`, and the producer and run that completed it. Update uses these entries to carry forward pages whose sources did not change. |
| `openwiki/.run.json` | No | Transient checkpoint for an interrupted run. Both workflows delete it after generation. |

The recorded status controls whether an update can be skipped. An update that finds a clean working tree, no issues in the Claims checks, and only `openwiki/` or ignored changes since the recorded `gitHead` takes the no-op path and makes no model calls. An interrupted record never skips, so a run that follows an interrupted run always performs real work.

When the baseline is usable, the update plans only the pages affected by the changed source paths and carries the rest forward through the page manifest. When the recorded commit is unreadable (for example after a history rewrite or in a shallow clone), the affected pages keep their checkpoint and are reviewed again rather than trusted. These rules come from the `openwiki` 0.9.0 package; the committed state files above are the observable evidence of them.

`init` rebuilds the whole wiki. It is selected only by the manual input or by a missing `openwiki/index.md`, so a normal push never rebuilds every page.

## Scope: `openwiki/INSTRUCTIONS.md`

`openwiki/INSTRUCTIONS.md` is the repository-wide instruction set the generator reads on every run. It sets what the wiki documents:

- the skill set under `plugins/rezerwo-skills/skills/`: what each skill does, its input and output, and how skills chain together from plan, to plan review, to implementation, to implementation review;
- the CI workflows in `.github/workflows/` and the scripts in `scripts/`: what the skill checks and app checks verify, where the scripts take their base pull request, and what the cost limits are;
- the `app/` area, briefly, with links to the separate application wiki under `app/openwiki/`.

It excludes `fixtures/`, `demo/`, `node_modules/`, and `test/`. The `scripts/openwiki/node_modules` directory is never described in the wiki. Because `openwiki/INSTRUCTIONS.md` is also a trigger path of the push workflow, editing the scope causes a regeneration on the next push to `main`.

## Generated pages are not edited by hand

The generated pages, including this one, are overwritten by the next `init` or `update` run. The repository's `AGENTS.md` says the same thing: generated OpenWiki pages should not be hand-edited, and changes should go to source code or docs so OpenWiki can regenerate them. A correction to a generated page therefore belongs in the source it describes, or in `openwiki/INSTRUCTIONS.md` if it concerns scope.

`AGENTS.md` and `CLAUDE.md` are part of the same mechanism. `AGENTS.md` holds an OpenWiki managed block between the `OPENWIKI:START` and `OPENWIKI:END` markers, which tells agents when to consult the generated wiki. The generator maintains that block, and both workflows stage `AGENTS.md` so that changes to it are committed with the wiki.

## Configuration

Values are not reproduced here; the table lists names, where they are set, and what they control.

| Name | Kind | Set in | Effect |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | secret | both workflows | Required model credential. |
| `OPENWIKI_PROVIDER` | fixed value `anthropic` | both workflows | Selects the Anthropic provider. |
| `OPENWIKI_MODEL_ID` | repository variable, default `claude-haiku-5-5` | `openwiki` workflow | Model used for generation; the update workflow hard-codes `claude-haiku-5-5`. |
| `OPENWIKI_PAGE_CONCURRENCY` | fixed value `8` | `openwiki` workflow | Number of page workers. The update workflow leaves it unset, so the OpenWiki default applies. |
| `OPENWIKI_TELEMETRY_DISABLED` | fixed value `1` | `openwiki` workflow | Turns off OpenWiki telemetry for CI runs. |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | secrets | `openwiki` workflow | Both must be set for Langfuse tracing to start. |
| `LANGFUSE_HOST` | repository variable | `openwiki` workflow | Langfuse endpoint; the preload defaults to the Langfuse cloud host when unset. |
| `OPENWIKI_LANGSMITH_API_KEY` | secret | `openwiki-update` workflow | Authenticates the LangSmith connector's code-mode pull. Extra workspaces use numbered variants. |
| `LANGSMITH_API_KEY` | secret | `openwiki-update` workflow | Optional tracing of the update run. |
| `LANGCHAIN_TRACING_V2`, `LANGCHAIN_PROJECT` | fixed values | `openwiki-update` workflow | Turn on LangSmith tracing and name the project `openwiki`. |
| `GITHUB_TOKEN` | built-in token | `openwiki` workflow | Used only for the push to `main`. The workflow sets `persist-credentials: false` on checkout. |

The Langfuse preload is loaded through `NODE_OPTIONS` only in the `openwiki` workflow. It is a no-op unless both Langfuse keys are present. When active, it starts an OpenTelemetry SDK with a Langfuse span processor, adds a callback handler tagged `openwiki` to every LangChain callback manager, and groups all pages of one run into one session identified by the GitHub run ID and attempt. The preload is not loaded in the update workflow at all, which uses LangSmith instead. The source is [`scripts/openwiki/langfuse-preload.mjs`](../../scripts/openwiki/langfuse-preload.mjs), and its dependencies are declared in [`scripts/openwiki/package.json`](../../scripts/openwiki/package.json).

## Failure modes and checks

- **Push run fails.** Nothing is committed or deployed. Fix the cause and rerun; the next run starts from the last committed wiki.
- **Push rebase fails three times.** The commit step exits with an error and the generated output is not on `main`. Rerun the workflow.
- **Scheduled run fails.** The pull request still opens with the pages that completed, and the job fails. Review and merge the pull request to keep the progress, or let the next run continue from it.
- **Pages not configured.** The `deploy` job fails when the Pages source is not GitHub Actions, while the commit on `main` still happens.
- **Overlapping runs.** Push and scheduled runs are not serialized together. Check the pull request for conflicts in `openwiki/`.

To verify a run, check the generate step's log for the `OpenWiki: --init` or `OpenWiki: --update` line, then confirm that `openwiki/.last-update.json` shows `status` set to `complete` and the expected `gitHead` after the commit.

## Related pages

- [CI and Scripts Toolchain](../architecture/ci-scripts-toolchain.md) for the skill-check and app-check pipelines and their cost limits.
- [Repository Layout and Area Owners](../architecture/repository-overview.md) for the areas this scope covers.
- [GitHub Actions and Comments](../integrations/github-actions-and-comments.md) for the other GitHub Actions integrations.
- [Trust Boundaries](../concepts/trust-boundaries.md) for why CI checkouts and generated content are treated as data.
- [Rezerwo App](../app/rezerwo-app.md) for the application area that the scope covers briefly.
