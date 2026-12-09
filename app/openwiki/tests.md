---
type: testing
title: Tests
description: Documents the API and frontend test suites, including the ApiFactory fixture, FakeTimeProvider test clock, test projects, and the commands used to execute them.
tags: [testing, tests, fixtures]
verified:
  - by: openwiki/0.7.2
    at: 2026-12-07T19:13:30.726Z
sources:
  - id: openwiki-source-c8458d6434eb5a597a9ae15c
    resource: repo://api/tests/Rezerwo.Api.Tests/ApiFactory.cs
  - id: openwiki-source-1004bbe8cfc37c66935e84a2
    resource: repo://check.sh
  - id: openwiki-source-7d09accb8d857aaca2968786
    resource: repo://web/apps/booking/__tests__/booking.test.tsx
  - id: openwiki-source-ff3f38b2854e4c02f64bded4
    resource: repo://web/apps/booking/__tests__/date-utils.test.ts
  - id: openwiki-source-14e56945b7c632a3b335dcec
    resource: repo://web/package.json
  - id: openwiki-source-3d94fba251831ad22978cb80
    resource: repo://web/vitest.config.ts
generated: { by: "openwiki/0.7.2", at: "2026-12-07T19:13:30.726Z" }
---

## API Tests

The API test project is located at `api/tests/Rezerwo.Api.Tests/`. It uses xUnit and Microsoft.AspNetCore.Mvc.Testing.

- `ApiFactory.cs` provides a `WebApplicationFactory<Program>` that configures an in-memory SQLite database per test and replaces the `TimeProvider` with a `FakeTimeProvider` instance exposed as the `Clock` property.
- The test clock is initialized to `2026-12-01T09:00:00Z`.
- Tests cover HTTP smoke tests, booking access, business rules, maintenance, and pricing.

Test execution for the API is performed via `check.sh api` (or `check.ps1 api`), which builds the solution and runs `dotnet test` on `api/Rezerwo.sln`.

## Frontend Tests

The frontend uses Vitest with jsdom. Configuration is in `web/vitest.config.ts`, which sets the jsdom environment and loads `apps/booking/__tests__/setup.ts` for the booking workspace.

- Unit and component tests reside under `apps/booking/__tests__/` and `apps/admin/__tests__/`.
- The root `web/package.json` defines `npm run check` (typecheck + `npm test -- --run`) and `npm test`.

Frontend tests are executed via `check.sh web` (or `check.ps1 web`), which runs `npm run check` inside the `web/` directory after verifying Node.js 22+.

## Running All Tests

`check.sh all` (or `check.ps1 all`) executes both the API and frontend test suites sequentially.
