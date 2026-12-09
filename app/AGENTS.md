# Agent instructions

Rezerwo is a room booking application with a .NET API and a Next.js frontend.
Before making changes, read `api/AGENTS.md` or `web/AGENTS.md`, depending on the scope.
Domain rules: `context/foundation/zlote-reguly.md`.
Project documentation is in `context/`; `context/foundation/` describes stable rules.

Write documentation, plans, clarifications and reviews in English. Tickets in `tickets/` stay in Polish. Preserve the original syntax of code identifiers and commands. Run `./setup.sh` and `./check.sh` (from `app/`) with `api`, `web` or `all` if the required SDK and packages are available.

Do not read, copy or commit `.env`, `.env.local`, `*.db`, production data or secrets. Do not change tests just to hide a regression. A code change should have a test or a documented reason for not having one.

## Locations

Plans and reviews live in `.plans/` in the repository root, one level above `app/`:

- Plans: `.plans/<KEY>.md` and `.plans/<KEY>-changes.md`.
- Clarifications: `.plans/<KEY>-clarifications.md`, with the sections `## Decisions`, `## Acceptance criteria (refined)`, `## Out of scope` and `## Assumptions`.
- Plan reviews: `.plans/<KEY>-review.md`; implementation reviews: `.plans/<KEY>-impl-review.md`.
- Post-implementation learnings: `.knowledge/`.

## Neighboring repositories

Rezerwo consists of three repositories, typically cloned side by side:

- `rezerwo-app` - the application: .NET API (`api/`) and frontend (`web/`).
- `rezerwo-e2e` - end-to-end tests (Playwright) for the employee app and office manager dashboard.
- `rezerwo-reports` - office manager reports and metric definitions.

User-visible changes usually require checking the tests in `rezerwo-e2e`.

<!-- OPENWIKI:START -->

## OpenWiki

This repository has a generated `openwiki/` evidence index. It is optional just-in-time context, not required startup reading.

- Do not enumerate, preload, or search wikis at task start. Use retrieval when the user asks for it, when unfamiliar architecture or dependency behavior materially affects the task, or when source inspection leaves an important uncertainty. Stop once the question is grounded.
- When those conditions apply and OpenWiki retrieval tools are available, use `openwiki_search` for just-in-time context and `openwiki_read` for the relevant complete sections. If search returns `workspace_required`, ask which listed workspace to use and retry with its ID.
- Use `openwiki_list_workspaces` or `openwiki_list_wikis` when workspace membership itself needs to be discovered.
- If the retrieval tools are unavailable, read `openwiki/quickstart.md` and follow its links to the relevant pages.
- Treat source code and tests as authoritative. A brief's unknowns and review items are verification gaps, not automatic requirements.
- Prefer the narrowest quiet validation that proves the changed behavior. Preserve complete failure output.

Refresh this wiki manually using the brief in `openwiki/INSTRUCTIONS.md`. Update source code or docs rather than hand-editing generated pages.

<!-- OPENWIKI:END -->
