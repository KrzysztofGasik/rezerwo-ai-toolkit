---
type: Reference
title: OpenWiki Generation in CI
description: How the openwiki.yml GitHub Actions workflow generates the wiki under openwiki/ with the pinned openwiki package, selects init or update mode, commits the output to main, and exports the visualizer to GitHub Pages, including what is traced in Langfuse and what the workflow does not do.
tags: [openwiki, ci, github-actions, generation, langfuse, github-pages]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-6d3ac2bdfb0e76882a670989
    resource: repo://.github/workflows/openwiki.yml
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-dbe2b6f2079c698a9f922357
    resource: repo://scripts/openwiki/langfuse-preload.mjs
  - id: openwiki-source-94f6e774cd43fdd337a89129
    resource: repo://scripts/openwiki/node_modules/openwiki/dist/agent/prompts/code.js
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---

# OpenWiki Generation in CI

The wiki under `openwiki/` is generated, not written by hand. A single GitHub Actions workflow, `openwiki` (`.github/workflows/openwiki.yml`), runs the pinned `openwiki` package (version 0.9.0, declared in `scripts/openwiki/package.json`) against the repository. It reacts to changes merged into `main`, commits the regenerated wiki back to `main`, and publishes the visualizer export to GitHub Pages. This page explains that path: which mode it selects, what the generator reads, where the incremental-update state lives, and what the workflow deliberately does not do.

The repository has no scheduled OpenWiki job. The `openwiki` workflow declares only a push trigger on `main` and a manual `workflow_dispatch`, so a generation happens when relevant code lands on `main` or when someone starts it by hand.

For the other CI pipelines (skill checks and app checks) see [CI and Scripts Toolchain](../architecture/ci-scripts-toolchain.md). For the overall repository layout see [Repository Layout and Area Owners](../architecture/repository-overview.md). For the Langfuse tracing backend see [Langfuse Tracing](../integrations/langfuse-tracing.md), and for cost limits see [Cost and Limits](cost-and-limits.md).

## Triggers and mode selection

The workflow runs in two situations:

- a push to `main` that changes `plugins/**`, `app/**`, `openwiki/INSTRUCTIONS.md`, or `scripts/openwiki/**`;
- a manual `workflow_dispatch` with a `mode` input whose choices are `update` (default) and `init`.

The generate step selects the mode with a small shell rule. The run is `init` when the manual input is `init` or when `openwiki/index.md` does not exist. Otherwise it is `update`. In practice this means:

- a push that only touches the listed paths runs an **update**, which rewrites only the pages whose sources changed;
- an **init** rebuilds the whole wiki. It runs when the manual input asks for it, or on a fresh checkout where `openwiki/index.md` is missing, so a normal push never rebuilds every page.

The directory `index.md` files are not planned pages. They are generated deterministically by the generator after the run, and the prompts tell the model not to create or edit them. The mode rule only checks whether `openwiki/index.md` exists.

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

The `build` job first installs the workflow's own dependencies with `npm ci --prefix scripts/openwiki`, using the lock file in `scripts/openwiki/`. The generate step then runs the generator with `-p` and, after it finishes, deletes `openwiki/.run.json`, the transient run state, so it is never committed.

Manual runs have a second rule. The generate and export steps run for any ref, but the commit step is conditioned on `github.ref == 'refs/heads/main'` and the `deploy` job requires `main` as well. A run dispatched from a feature branch therefore produces a wiki and a Pages artifact for inspection, and nothing reaches the repository or the public site. Generated index pages are not part of that plan either: they are regenerated from the pages on each run.

The commit step stages only `openwiki/`, `CLAUDE.md`, and `AGENTS.md`. If the staged tree equals `HEAD`, it logs that the wiki is unchanged and exits. Otherwise it commits as `github-actions[bot]` with the message `docs: deploy OpenWiki [skip ci]`, which the `[skip ci]` marker keeps from re-triggering pipelines. The push is attempted up to three times; between attempts the job fetches `main` and rebases the new commit onto it, so a concurrent merge does not lose the generated output. If all attempts fail the step exits with an error.

Because the commit step runs only after a successful generation (it has no `if: always()`), a failed push-triggered run commits nothing. Its partial pages are discarded with the runner, and the next run starts again from the last committed state.

The `deploy` job is separate from `build`. It runs only when the build succeeded and the ref is `main`, uploads the visualizer export produced by `openwiki visualize openwiki --export site`, and publishes it with GitHub Pages. The workflow header states that the repository's Pages source must be set to GitHub Actions.

Runs of this workflow share the concurrency group `openwiki` with `cancel-in-progress: false`. A new run waits for the running one instead of cancelling it, which protects a long generation whose work would otherwise be lost.

## Incremental update state

Update mode is designed to rewrite only what changed. The generator keeps its state in files under `openwiki/`:

| File | Committed | Role |
|---|---|---|
| `openwiki/.last-update.json` | Yes | Records the command, model, `status` (`complete` or `interrupted`), language, `gitHead`, and timestamp of the last run. The next update diffs from its `gitHead`. |
| `openwiki/.page-manifest.json` | Yes | Per page: the `gitHead` and `sourceFingerprint` it was verified against, its `pageVersion`, and the producer and run that completed it. Update uses these entries to carry forward pages whose sources did not change. |
| `openwiki/.run.json` | No | Transient checkpoint for an interrupted run. The workflow deletes it after generation. |

The recorded status controls whether an update can be skipped. An update that finds a clean working tree, no issues in the Claims checks, and only `openwiki/` or ignored changes since the recorded `gitHead` takes the no-op path and makes no model calls. An interrupted record never skips, so a run that follows an interrupted run always performs real work.

When the baseline is usable, the update plans only the pages affected by the changed source paths and carries the rest forward through the page manifest. When the recorded commit is unreadable (for example after a history rewrite or in a shallow clone), the affected pages keep their checkpoint and are reviewed again rather than trusted. These rules come from the `openwiki` 0.9.0 package; the committed state files above are the observable evidence of them.

## Scope: `openwiki/INSTRUCTIONS.md`

`openwiki/INSTRUCTIONS.md` is the repository-wide instruction set the generator reads on every run. It sets what the wiki documents:

- the skill set under `plugins/rezerwo-skills/skills/`: what each skill does, its input and output, and how skills chain together from plan, to plan review, to implementation, to implementation review;
- the CI workflows in `.github/workflows/` and the scripts in `scripts/`: what the skill checks and app checks verify, where the scripts take their base pull request, and what the cost limits are;
- the `app/` area, briefly, with links to the separate application wiki under `app/openwiki/`.

It excludes `fixtures/`, `demo/`, `node_modules/`, and `test/`. The `scripts/openwiki/node_modules` directory is never described in the wiki. Because `openwiki/INSTRUCTIONS.md` is also a trigger path of the push workflow, editing the scope causes a regeneration on the next push to `main`.

## Generated pages are not edited by hand

The generated pages, including this one, are overwritten by the next `init` or `update` run. The repository's `AGENTS.md` says the same thing: generated OpenWiki pages should not be hand-edited, and changes should go to source code or docs so OpenWiki can regenerate them. A correction to a generated page therefore belongs in the source it describes, or in `openwiki/INSTRUCTIONS.md` if it concerns scope.

`AGENTS.md` and `CLAUDE.md` are part of the same mechanism. `AGENTS.md` holds an OpenWiki managed block between the `OPENWIKI:START` and `OPENWIKI:END` markers, which tells agents when to consult the generated wiki. The generator maintains that block, and the workflow stages `AGENTS.md` so that changes to it are committed with the wiki.

## Configuration

Values are not reproduced here; the table lists names, where they are set, and what they control.

| Name | Kind | Set in | Effect |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | secret | `openwiki` workflow | Required model credential. |
| `OPENWIKI_PROVIDER` | fixed value `anthropic` | `openwiki` workflow | Selects the Anthropic provider. |
| `OPENWIKI_MODEL_ID` | repository variable, default `claude-haiku-5-5` | `openwiki` workflow | Model used for generation. |
| `OPENWIKI_PAGE_CONCURRENCY` | fixed value `8` | `openwiki` workflow | Number of page workers. |
| `OPENWIKI_TELEMETRY_DISABLED` | fixed value `1` | `openwiki` workflow | Turns off OpenWiki telemetry for CI runs. |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | secrets | `openwiki` workflow | Both must be set for Langfuse tracing to start. |
| `LANGFUSE_HOST` | repository variable | `openwiki` workflow | Langfuse endpoint; the preload defaults to the Langfuse cloud host when unset. |
| `GITHUB_TOKEN` | built-in token | `openwiki` workflow | Used only for the push to `main`. The workflow sets `persist-credentials: false` on checkout. |

The Langfuse preload is loaded through `NODE_OPTIONS` (`--import` of `scripts/openwiki/langfuse-preload.mjs`) in the `openwiki` workflow. It is a no-op unless both Langfuse keys are present. When active, it starts an OpenTelemetry SDK with a Langfuse span processor, adds a callback handler tagged `openwiki` to every LangChain callback manager, and groups all pages of one run into one session identified by the GitHub run ID and attempt. The source is [`scripts/openwiki/langfuse-preload.mjs`](../../scripts/openwiki/langfuse-preload.mjs), and its dependencies are declared in [`scripts/openwiki/package.json`](../../scripts/openwiki/package.json).

## Failure modes and checks

- **Push run fails.** Nothing is committed or deployed. Fix the cause and rerun; the next run starts from the last committed wiki.
- **Push rebase fails three times.** The commit step exits with an error and the generated output is not on `main`. Rerun the workflow.
- **Pages not configured.** The `deploy` job fails when the Pages source is not GitHub Actions, while the commit on `main` still happens.
- **Overlapping runs.** Runs are serialized within the `openwiki` concurrency group only. There is no other OpenWiki workflow in the repository that could write `openwiki/` concurrently.

To verify a run, check the generate step's log for the `OpenWiki: --init` or `OpenWiki: --update` line, then confirm that `openwiki/.last-update.json` shows `status` set to `complete` and the expected `gitHead` after the commit.

## Related pages

- [CI and Scripts Toolchain](../architecture/ci-scripts-toolchain.md) for the skill-check and app-check pipelines and their cost limits.
- [Repository Layout and Area Owners](../architecture/repository-overview.md) for the areas this scope covers.
- [Langfuse Tracing](../integrations/langfuse-tracing.md) for the tracing backend used by the preload.
- [Cost and Limits](cost-and-limits.md) for the cost limits that the scope documents.
- [Trust Boundaries](../concepts/trust-boundaries.md) for why CI checkouts and generated content are treated as data.
- [Rezerwo App](../app/rezerwo-app.md) for the application area that the scope covers briefly.
