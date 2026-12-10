---
type: "Reference"
title: "Langfuse integration"
description: "Optional Langfuse integration: CI run traces from metrics files, the merged 1/0 score written when a PR closes, OpenWiki LangChain tracing through a preload module, and the LANGFUSE_* configuration variables and failure behavior."
tags: [langfuse, tracing, observability, ci, openwiki, opentelemetry]
openwiki_generated: true
verified:
  - by: openwiki/0.9.0
    at: 2026-12-10T04:36:42.495Z
sources:
  - id: openwiki-source-a93685e987641a3295111897
    resource: repo://.github/workflows/app-check.yml
  - id: openwiki-source-18652bc88a7327118ebe199f
    resource: repo://.github/workflows/langfuse-pr-closed.yml
  - id: openwiki-source-6d3ac2bdfb0e76882a670989
    resource: repo://.github/workflows/openwiki.yml
  - id: openwiki-source-b27de6cbc17c225c5a526564
    resource: repo://.github/workflows/skill-check.yml
  - id: openwiki-source-2bd009b5887553af45204b4d
    resource: repo://schemas/metrics.json
  - id: openwiki-source-42e6e72db2edf0e7ba9927f2
    resource: repo://scripts/app-report.mjs
  - id: openwiki-source-dbe2b6f2079c698a9f922357
    resource: repo://scripts/openwiki/langfuse-preload.mjs
  - id: openwiki-source-0cb0d19b03b774eb62ef10f7
    resource: repo://scripts/report.mjs
  - id: openwiki-source-4ed0041efde0dbb9c8e4d560
    resource: repo://scripts/to-langfuse.mjs
  - id: openwiki-source-17d9a76366a5488b12305668
    resource: repo://test/ci-scripts.test.mjs
generated: { by: "openwiki/0.9.0", at: "2026-12-10T04:36:42.495Z" }
---


# Langfuse integration

This page covers the three Langfuse paths in the repository:

1. **CI traces.** Each `skill-check` or `app-check` workflow run writes its metrics file to Langfuse as one OTLP trace.
2. **Merged score.** When a PR closes, a separate workflow adds a `merged` score (1 = accepted, 0 = rejected) to the traces of that PR's CI runs. This makes it possible to compare the review cost of accepted and rejected PRs.
3. **OpenWiki tracing.** The OpenWiki generator loads a preload module that sends its LangChain calls to Langfuse through the OpenTelemetry SDK.

Langfuse is optional everywhere. Without both `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY`, nothing is sent. `to-langfuse.mjs` checks the keys before it does anything else and prints `Langfuse: brak LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY – pomijam wysyłkę.` (no keys, skipping the send) and exits with 0, and the OpenWiki preload does nothing. The CI and OpenWiki runs still succeed. A failed send (unreachable host, rejected key) is reported as a `::warning::` line and does not fail the step.

The configuration variables are:

| Variable | Purpose |
| --- | --- |
| `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` | Basic-auth credentials. Both must be set; if either is missing, the scripts skip sending. |
| `LANGFUSE_HOST` | Base URL. The default is `https://cloud.langfuse.com`, and a trailing slash is removed. It is read from the repository variable `vars.LANGFUSE_HOST`. |
| `GITHUB_TOKEN`, `GITHUB_REPOSITORY` | Only used by the `--pr-closed` scoring mode. |

## Components

- **`scripts/to-langfuse.mjs`** is the single CI-side exporter. It has two modes: sending a metrics file (`node scripts/to-langfuse.mjs metrics.json`) and scoring a closed PR (`--pr-closed --pr N --head-ref BRANCH --merged true|false`).
- **`.github/workflows/langfuse-pr-closed.yml`** runs the scoring mode when a PR to `main` is closed.
- **`scripts/openwiki/langfuse-preload.mjs`** is loaded by Node before the OpenWiki generator. It is the only Langfuse integration on the OpenWiki side.
- **`schemas/metrics.json`** defines the input contract for the metrics file (`schemaVersion` 2). Its description states that the file has one record per workflow run and does not contain raw model responses.

The metrics file is produced by the CI reporters (`scripts/report.mjs` for skill-check and `scripts/app-report.mjs` for app-check). Both set `run.kind`, `run.id` (from `GITHUB_RUN_ID`), `run.attempt` (from `GITHUB_RUN_ATTEMPT`, default 1), `run.repository` (from `GITHUB_REPOSITORY`), `run.pr`, and `run.headSha` from the GitHub environment. The send step is in `skill-check.yml` and `app-check.yml`; both run `trusted/scripts/to-langfuse.mjs`, which is the copy of the script from the base commit. For the surrounding CI pipeline see [CI scripts toolchain](../architecture/ci-scripts-toolchain.md) and [GitHub Actions and comments](./github-actions-and-comments.md).

## CI traces: one trace per workflow run

When `to-langfuse.mjs` receives a metrics file, it builds one OTLP/HTTP JSON payload and posts it to `/api/public/otel/v1/traces` with the header `x-langfuse-ingestion-version: 4`. The payload contains one trace per workflow run with this shape:

```mermaid
flowchart TD
  A[metrics.json] --> B[modelCalls: skills, eval cases, judge, reviews]
  A --> C[Root span: kind name, PR metadata, verdict and cost output]
  B --> D1[Generation: security step]
  B --> D2[Generation: eval candidate and reference per case]
  B --> D3[Generation: judge per case]
  B --> D4[Generation: plan and impl review]
  C --> P[POST /api/public/otel/v1/traces]
  D1 --> P
  D2 --> P
  D3 --> P
  D4 --> P
```

Key properties of this mode:

- **Root span.** The root span is named after the run kind (`skill-check` or `app-check`) and is tagged `langfuse.observation.type = span`. Its output contains only verdicts, gate results, eval scores, finding counts, and the total cost. Review text is not included, because review comments can quote PR code.
- **Generation spans.** Every model call recorded in the metrics file becomes a child span of type `generation`. A call is either a security check, an eval case variant (`candidate` or `baseline`/`without`), a judge call, or a review (`plan-review` or `impl-review`). Each generation carries the model name, input and output token counts when present, and `cost_details.total`. Its metadata (skill, step, case, variant, score, verdict, findings, ticket) is written under `langfuse.observation.metadata.*`.
- **Shared trace attributes.** Trace-level attributes such as `langfuse.session.id`, `langfuse.user.id`, tags, and metadata (PR, author, head SHA, run id, attempt, total cost) are copied onto every span, because Langfuse filters and aggregates by observation. The session id is `<repository>#<pr>`, and the tags are the run kind and `pr-<number>`. The metadata keys are written as `langfuse.trace.metadata.*`, for example `langfuse.trace.metadata.total_cost_usd`.
- **Synthetic timing.** Model calls have no real start times in the metrics file. Each generation is placed sequentially after the previous one using its `durationMs`, and the root span spans them all (at least 1 ms long).

Invariant: the same metrics file always produces the same trace id, because the id is derived from the run identity (see below). Sending the same file twice yields two identical traces with the same trace id. The test `to-langfuse: wysyła ślad OTLP z generacjami i stałym traceId` in `test/ci-scripts.test.mjs` checks this and the presence of generation spans.

## Deterministic trace id

`traceIdFor(repository, kind, runId, attempt)` computes the trace id as the first 32 hex characters of the SHA-256 of `repository:kind:runId:attempt`. The sender passes `run.repository`, or the literal `local` when that field is empty. The root span id is the first 16 hex characters of the SHA-256 of `<traceId>:root`, and each generation span id is derived in the same way from the trace id and its index.

This function is what makes later scoring possible. The scoring mode does not store trace ids anywhere. Instead, it recomputes them from the GitHub Actions data of the PR's runs, using the same function and the same inputs. The sender takes the repository, run id, and attempt from the metrics file, which the reporters filled from `GITHUB_REPOSITORY`, `GITHUB_RUN_ID`, and `GITHUB_RUN_ATTEMPT`. The scoring mode uses `GITHUB_REPOSITORY`, `run_id`, and `run_attempt` from the API, so the two computations agree when the environment matches.

## Merged scoring after PR close

The `langfuse-pr-closed` workflow runs on `pull_request` `closed` events for branch `main`. It only runs when the head repository is the same as the base repository, so fork PRs are skipped. It checks out the base SHA, so the scoring script comes from the base branch. It passes `PR_NUMBER`, `HEAD_REF`, and `MERGED` to `to-langfuse.mjs --pr-closed`.

```mermaid
flowchart TD
  A["PR to main closed, same repository"] --> B["Checkout base SHA, run to-langfuse.mjs --pr-closed"]
  B --> C{"Both Langfuse keys set?"}
  C -- no --> S["Print skip message, exit 0"]
  C -- yes --> D["List pull_request runs for head branch, up to 5 pages"]
  D --> E["Keep skill-check and app-check runs that belong to this PR"]
  E --> F["Recompute trace id for attempts 1 to run_attempt"]
  F --> G["POST /api/public/ingestion with score-create events named merged"]
```

The scoring mode works like this:

1. It lists workflow runs with `event=pull_request` and `branch=<head ref>` from the GitHub API, up to 5 pages of 100 runs.
2. It keeps only runs whose name is `skill-check` or `app-check`. A run is kept when its `pull_requests` list is empty or contains the closed PR number.
3. For each kept run, it recomputes one trace id per attempt, from attempt 1 up to `run_attempt`. A rerun therefore gets its own trace and its own score.
4. It sends one `score-create` event per trace through `/api/public/ingestion`. The score is named `merged`, has data type `BOOLEAN`, value `1` for merged PRs and `0` otherwise, and a comment such as `PR #N przyjęty` or `PR #N odrzucony`.
5. The score id is the first 32 hex characters of the SHA-256 of `<traceId>:merged`. Closing the same PR again therefore overwrites the existing score rather than adding a duplicate.

If no runs match, the script logs that there is nothing to score and exits normally.

The intended use is cost comparison. Because each CI trace carries `langfuse.trace.metadata.total_cost_usd` and the `merged` score sits on the same trace, Langfuse can compare the review and check cost of accepted PRs with that of rejected PRs. The cost fields themselves are described in [Cost and limits](../operations/cost-and-limits.md) and the verdict vocabulary in [Verdicts and metrics](../concepts/verdicts-and-metrics.md).

Limitations to keep in mind:

- The lookup is by head branch name. If the branch was reused for another PR, runs whose `pull_requests` list is empty may be included.
- The lookup stops after 500 runs. For a very long-lived branch, older runs may not be scored.

## Failure handling

Langfuse must never block a PR. The main path of `to-langfuse.mjs` catches every error and prints `::warning::Langfuse: <message>` instead of failing. The workflows therefore exit successfully even if the Langfuse host is down or rejects the key. The send step in the skill-check workflow states this explicitly. The label-removal step that follows is separate and is not part of the Langfuse path.

Two more behaviours follow from the same design:

- A missing key or a missing metrics file in the sending path is a skip or a warning, not an error. The key check runs before either mode, so `--pr-closed` also skips without both keys. The test `to-langfuse: bez kluczy nic nie wysyła i kończy się sukcesem` in `test/ci-scripts.test.mjs` checks the no-key path.
- The score body is sent with `post`, which throws on non-2xx responses. All `merged` scores for one PR are sent in a single batch, so a failed score produces a warning, and the remaining traces in that batch are not retried.

## OpenWiki tracing via preload

The OpenWiki generation job in `.github/workflows/openwiki.yml` sets `NODE_OPTIONS=--import <workspace>/scripts/openwiki/langfuse-preload.mjs` and passes the Langfuse secrets and `LANGFUSE_HOST` to the generate step only. Because the preload is loaded before the `openwiki` binary, it runs in the same process and can patch the same LangChain modules.

When both keys are set, `langfuse-preload.mjs` does three things:

1. **Starts an OpenTelemetry SDK.** It creates a `NodeSDK` with a `LangfuseSpanProcessor` that exports every span (`shouldExportSpan` returns true). This is deliberate: the default filter would drop LangGraph spans. Export mode is `immediate`.
2. **Adds a Langfuse callback handler to every LangChain callback manager.** LangChain does not create OTel spans by itself, and its configure hook lives in `AsyncLocalStorage` where the preload cannot reach it. The preload therefore wraps `CallbackManager._configureSync` and adds a `CallbackHandler` from `@langfuse/langchain` to each manager that does not already have it. Both modules are imported from the same path that OpenWiki uses, so the instances match.
3. **Sets trace metadata.** The handler is tagged `openwiki`. Its session id is `openwiki-<GITHUB_RUN_ID>-<GITHUB_RUN_ATTEMPT>`, so all pages of one generation run are grouped together. Its trace metadata includes `ref`, `head_sha`, and `run_id`.

The SDK is shut down from a process `beforeExit` listener, which flushes pending spans once. Without keys the module does nothing, and OpenWiki runs without tracing.

Operational notes:

- The OpenWiki workflow sets `OPENWIKI_TELEMETRY_DISABLED=1`, which turns off OpenWiki's own telemetry. The Langfuse path is independent of that flag.
- The workflow commits and publishes the wiki only on `main`. A manual run from another branch still generates the wiki and its trace, but does not commit or publish. See [OpenWiki generation](../operations/openwiki-generation.md) for the run modes.

## Relationship between the two paths

The CI path and the OpenWiki path share the Langfuse project and the credentials, but they are built differently:

- The CI path builds OTLP JSON by hand from a metrics file. It gives one trace per workflow run, with the cost and verdict data that the PR review workflows already produce. It does not capture the individual model prompts.
- The OpenWiki path relies on the Langfuse SDK and LangChain callbacks, so every LangChain invocation becomes a span automatically.

Because the CI path is file-based and deterministic, it can be replayed and scored later. The OpenWiki path is live and has no stable trace id, so it cannot receive a `merged` score.

## Testing

Focused checks that protect this behaviour:

- `test/ci-scripts.test.mjs`, `to-langfuse: bez kluczy nic nie wysyła i kończy się sukcesem`: the no-key path sends nothing and succeeds.
- `test/ci-scripts.test.mjs`, `to-langfuse: wysyła ślad OTLP z generacjami i stałym traceId`: the OTLP endpoint, the basic-auth header, the span count (root, security, two variants, judge), the deterministic trace id across two sends, the session id, and the generation type.

No test covers the scoring mode or the OpenWiki preload directly. Changes to `traceIdFor`, the merged score id, or the preload's callback patch should be checked manually against a Langfuse test project.
