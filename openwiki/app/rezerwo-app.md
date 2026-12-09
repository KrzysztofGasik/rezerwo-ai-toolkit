---
type: overview
title: Rezerwo Application in app/
description: Overview of the Rezerwo practice booking application in app/ (.NET 10 API, Next.js frontend, SQLite, tickets), its setup and check scripts, production guardrails, known gaps, and links to the detailed wiki in app/openwiki/.
tags: [rezerwo, overview, api, frontend, setup, checks, tickets, sqlite]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-09T21:32:46.206Z
sources:
  - id: openwiki-source-70bcef2e30b2acdb66b7a104
    resource: repo://app/.claude/hooks/hook-blokada-prod.ps1
  - id: openwiki-source-fb39141cd3253038af03da16
    resource: repo://app/.claude/hooks/hook-blokada-prod.sh
  - id: openwiki-source-f03b17b23c7f7ee21475287e
    resource: repo://app/.claude/settings.json
  - id: openwiki-source-7d4a218129943385490125df
    resource: repo://app/api/db/migrations/001_init.up.sql
  - id: openwiki-source-e229c6f17a4dbcb24b2abf14
    resource: repo://app/api/db/migrations/002_billing.up.sql
  - id: openwiki-source-5b98d7e4be74af10be5357e0
    resource: repo://app/api/src/Rezerwo.Api/Access/AccessService.cs
  - id: openwiki-source-26f8f5dab34016d68b1be356
    resource: repo://app/api/src/Rezerwo.Api/appsettings.json
  - id: openwiki-source-5c353802bba1c4cbd5e8b308
    resource: repo://app/api/src/Rezerwo.Api/Billing/BillingController.cs
  - id: openwiki-source-ce84b8cfebb90a373844a4fa
    resource: repo://app/api/src/Rezerwo.Api/Billing/BillingService.cs
  - id: openwiki-source-a3d5aed41e894f34fb57300f
    resource: repo://app/api/src/Rezerwo.Api/Bookings/BookingsController.cs
  - id: openwiki-source-5fbee2c2407cc7ab0942062b
    resource: repo://app/api/src/Rezerwo.Api/Bookings/BookingService.cs
  - id: openwiki-source-7438d115d6857c960de60257
    resource: repo://app/api/src/Rezerwo.Api/Infrastructure/Db.cs
  - id: openwiki-source-a8fd2e2e9406cfeb24da8d10
    resource: repo://app/api/src/Rezerwo.Api/Infrastructure/DevAuth/DevAuthenticationExtensions.cs
  - id: openwiki-source-bd85e202c0e4fe43e7d5f1b8
    resource: repo://app/api/src/Rezerwo.Api/Infrastructure/DevAuth/DevAuthenticationHandler.cs
  - id: openwiki-source-9715c4bf43a002ee28c4735e
    resource: repo://app/api/src/Rezerwo.Api/Infrastructure/SqliteExtensions.cs
  - id: openwiki-source-0ee6aab20add4bb2072f7cae
    resource: repo://app/api/src/Rezerwo.Api/Maintenance/MaintenanceController.cs
  - id: openwiki-source-3cf56a0520c080888617010f
    resource: repo://app/api/src/Rezerwo.Api/Maintenance/MaintenanceService.cs
  - id: openwiki-source-1397e9fac11c82012afe31ac
    resource: repo://app/api/src/Rezerwo.Api/Pricing/PricingService.cs
  - id: openwiki-source-eefeeaff1d253abfbc38ef8a
    resource: repo://app/api/src/Rezerwo.Api/Program.cs
  - id: openwiki-source-c57eecaf2c29377d0a9ece73
    resource: repo://app/api/src/Rezerwo.Api/Properties/launchSettings.json
  - id: openwiki-source-6360f2f30cce40d41c7691ee
    resource: repo://app/api/src/Rezerwo.Api/Rooms/AdminRoomsController.cs
  - id: openwiki-source-3e983bdc81161348951bc93b
    resource: repo://app/api/src/Rezerwo.Api/Rooms/RoomModels.cs
  - id: openwiki-source-df7cd3237e7130b8aefba319
    resource: repo://app/api/src/Rezerwo.Api/Rooms/RoomsController.cs
  - id: openwiki-source-3ba9e6ca9bb913bcb20c83c5
    resource: repo://app/api/tests/Rezerwo.Api.Tests/ApiFactory.cs
  - id: openwiki-source-687063dc1506fe6e7f594c20
    resource: repo://app/api/tests/Rezerwo.Api.Tests/BookingAccessTests.cs
  - id: openwiki-source-3738ab205b1aaead4af980a7
    resource: repo://app/api/tests/Rezerwo.Api.Tests/BookingRulesTests.cs
  - id: openwiki-source-09f47052bf33b9b35e2462b0
    resource: repo://app/api/tests/Rezerwo.Api.Tests/BusinessRulesTests.cs
  - id: openwiki-source-c1fd57f3107b682f4ee576c2
    resource: repo://app/api/tests/Rezerwo.Api.Tests/HttpSmokeTests.cs
  - id: openwiki-source-cac6d2164a843f79ccd0b999
    resource: repo://app/api/tests/Rezerwo.Api.Tests/MaintenanceTests.cs
  - id: openwiki-source-3c9e6d0aed055a4e75bcdd54
    resource: repo://app/api/tests/Rezerwo.Api.Tests/Rezerwo.Api.Tests.csproj
  - id: openwiki-source-929156abd2e7648db0638942
    resource: repo://app/api/tools/DbAdmin/Program.cs
  - id: openwiki-source-298497c66b1b2ab94fdfa16d
    resource: repo://app/archive/prior-tickets/README.md
  - id: openwiki-source-eee47cdf9bce3fa9e032215a
    resource: repo://app/check.sh
  - id: openwiki-source-a36f0a781cd72dbf1ded296a
    resource: repo://app/README.md
  - id: openwiki-source-2283ee02a968fecedf8ca3cf
    resource: repo://app/setup.sh
  - id: openwiki-source-2d77eb4e1678fa8d541f3174
    resource: repo://app/tickets/REZ-100.md
  - id: openwiki-source-f99e676a5ff30c409d787cc6
    resource: repo://app/tickets/REZ-101.md
  - id: openwiki-source-0195b98c8b2d7cf1bcf2b32a
    resource: repo://app/web/apps/booking/__tests__/booking.test.tsx
  - id: openwiki-source-b37d41c30db6ec3b71c83001
    resource: repo://app/web/package.json
  - id: openwiki-source-b73b0b172ed5cfea5dfbf467
    resource: repo://app/web/packages/api-client/src/index.test.ts
  - id: openwiki-source-a8e64b7b672e6333ce765fab
    resource: repo://app/web/packages/api-client/src/index.ts
  - id: openwiki-source-6c9da42c2e9ec541c7e206c2
    resource: repo://app/web/vitest.config.ts
generated: { by: "openwiki/0.9.0", at: "2026-12-09T21:32:46.206Z" }
---

# Rezerwo Application in app/

Rezerwo is a practice room-booking application for offices in Warsaw and Lisbon. In this workshop repository it lives in `app/`, next to the skills, plans and CI at the repository root. It has two independent parts: an ASP.NET Core 10 API in `app/api/` (Dapper over SQLite) and an npm workspace in `app/web/` with an employee booking app, an office-manager dashboard and shared packages. The application is a sandbox for the skill workflow. It is not a production system, and its "prod" database is a local file.

Current work is described in `app/tickets/`: epic [REZ-100](../../app/tickets/REZ-100.md) and its API task [REZ-101](../../app/tickets/REZ-101.md). Earlier tasks in `app/archive/prior-tickets/` are spare material and are not current work.

## Requirements and scripts

- The API needs the .NET SDK 10 plus the .NET 10 and ASP.NET Core 10 runtimes. The web part needs Node.js 22 or later and npm. Docker and a database server are not needed.
- Run everything from `app/`. `./setup.sh all` (or `api` / `web`) checks the requirements, restores and builds the solution, runs `dotnet run --project api/tools/DbAdmin -- validate-config`, and creates `dev.db` and `prod.db` by starting the API until it listens. For the web part it runs `npm ci`.
- `./check.sh all` builds the solution and runs the NUnit tests with `dotnet test`, then runs `npm run check` in `web/`. That command runs a TypeScript typecheck in each workspace and then Vitest.

## How the parts connect

```mermaid
flowchart TD
  Emp["Employee app (apps/booking)"] --> Client["api-client package"]
  Mgr["Manager dashboard (apps/admin)"] --> Client
  Client -->|"API mode: HTTP with X-User-Id"| Api["ASP.NET Core API (api/src)"]
  Client -.->|"default: built-in sample data, no writes"| Sample["Sample data in code"]
  Api --> Db["SQLite dev.db or prod.db"]
  Migrations["db/migrations SQL files"] -->|"applied at startup"| Db
```

The diagram shows where data comes from. The frontend calls the API only when `NEXT_PUBLIC_API_MODE` is exactly `api`. Otherwise it returns sample data and saves nothing, so booking rules are enforced only by the API.

The API has no real sign-in. A Development-only authentication scheme reads the `X-User-Id` header, looks the user up in the `users` table, and turns the role and office into claims. The API refuses to start outside the Development and Testing environments. At startup it applies the SQL migrations once each, tracked in `schema_migrations`, then seeds demo offices, rooms, users and bookings, but only when the `offices` table is empty.

Booking rules are enforced in the API. A booking must be 30 minutes to 8 hours long, must start at least 30 minutes ahead, must fit the room capacity and office hours, and must not overlap a confirmed booking. Cancelling within two hours of the start costs half the booking price. Access rules are partly inline and partly unevenly enforced. For example, an employee can update another user's booking through `PUT /bookings/{id}`. Treat that as a known gap, not as intended behavior.

Billing and maintenance are admin-only. A billing run writes a new `billing_runs` row on every call and skips a failing cost center without reporting it. The maintenance endpoint anonymizes users who have been inactive for more than 12 months.

## Production guardrails

- `app/.claude/settings.json` denies reading `.env`, `.env.local` and `prod.db`, and asks before `git push`.
- The PreToolUse hooks in `app/.claude/hooks/` block Bash and PowerShell commands whose text contains `--env prod` or `prod.db`. This is a text match on the command, not a runtime control.
- `DbAdmin validate-config` requires the keys `PAYMENTS_API_KEY`, `SMTP_PASSWORD` and `PROD_DB_CONNECTION` to start with `FAKE-`. `show-config` redacts other values.
- Historical seed data is larger for `prod.db`: 1976 bookings instead of 56 in dev.

## Known gaps to verify before relying on them

- Lead-time check: the minimum-notice check in `BookingService.Create` subtracts wall-clock times from two time zones. For a Lisbon room this shifts the result by one hour, so a booking can start up to 30 minutes before the current time and still pass. No test covers this path.
- Authorization: an employee can update any booking through `PUT /bookings/{id}`, and `GET /bookings/{id}` returns the full record to any signed-in user.
- `AccessService` is registered but never called. Booking access checks are inline in the controller and service.
- Test coverage is thin for updates, billing, admin rooms and availability. `OverlappingBooking_IsRejected` catches its own assertion failures and asserts nothing.
- REZ-101 asks for a weekly booking count per room. The current room model has no such field, so the feature is still open.

## Links

- [App wiki index](../../app/openwiki/index.md): the detailed pages below.
- [Architecture](../../app/openwiki/architecture.md): API and web structure, and the frontend-to-API switch.
- [Quickstart](../../app/openwiki/quickstart.md): setup, running the apps, ports 3000, 3001 and 5078.
- [API endpoints](../../app/openwiki/api-endpoints.md): every HTTP route with its handler.
- [Data model](../../app/openwiki/data-model.md): SQLite tables, migrations and seed data.
- [Tests](../../app/openwiki/tests.md): API and frontend test suites and their commands.
- [Root README of app/](../../app/README.md): user-facing setup, users and troubleshooting.
- [AGENTS.md of app/](../../app/AGENTS.md): instructions for agents working in this directory.
- [setup.sh](../../app/setup.sh) and [check.sh](../../app/check.sh): the scripts described above.
