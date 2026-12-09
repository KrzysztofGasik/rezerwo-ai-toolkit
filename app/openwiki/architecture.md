---
type: architecture
title: Architecture
description: Structure of the api/ ASP.NET Core backend and web/ Next.js frontend monorepo, including how the frontend switches between live API and built-in sample data.
tags: [architecture, api, frontend, monorepo]
verified:
  - by: openwiki/0.7.2
    at: 2026-12-07T19:13:30.726Z
sources:
  - id: openwiki-source-8416159971e185e20f0d5f0c
    resource: repo://api/src/Rezerwo.Api/Program.cs
  - id: openwiki-source-14e56945b7c632a3b335dcec
    resource: repo://web/package.json
  - id: openwiki-source-8283e7499a1ac406af6d4b66
    resource: repo://web/packages/api-client/src/index.ts
generated: { by: "openwiki/0.7.2", at: "2026-12-07T19:13:30.726Z" }
---

The repository contains two independent deployable parts under `api/` and `web/`.

## API project

`api/Rezerwo.sln` is a .NET 10 solution whose only project is `api/src/Rezerwo.Api/Rezerwo.Api.csproj`.

- `Program.cs` registers controllers, a singleton `Db` (SQLite), `PricingService`, `BookingService`, `AccessService`, `BillingMgr` and `MaintenanceService`, then runs `Db.MigrateAsync` + `SeedAsync` on startup.
- Controllers live directly under `src/Rezerwo.Api/` (OfficesController.cs) and in feature folders: `Bookings/`, `Rooms/`, `Access/`, `Billing/`, `Pricing/`, `Maintenance/`.
- In Development the API enables CORS for `http://localhost:3000` and `http://localhost:3001` and accepts the `X-User-Id` header for authentication.

<!-- openwiki: broken internal link [../api-endpoints.md] file "../api-endpoints.md" does not exist. Fix the href or restore the target, then delete this comment. -->
The service listens on port 5078 and serves the endpoints documented in [api-endpoints.md](../api-endpoints.md).

## Web monorepo

`web/` is an npm workspace containing two Next.js applications and three shared packages.

- `apps/booking/` – employee booking UI (default dev command)
- `apps/admin/` – office-manager dashboard (runs on port 3001)
- `packages/api-client/` – typed client used by both apps
- `packages/date-utils/` and `packages/ui/` – shared utilities and components

`web/package.json` defines the workspaces and root scripts (`dev`, `build`, `check`).

## Frontend-to-API connection

`web/packages/api-client/src/index.ts` exports `apiMode` derived from `NEXT_PUBLIC_API_MODE`:

- When the variable is exactly `"api"`, every function (`getRooms`, `getBookings`, `createBooking`, …) performs a `fetch` against `NEXT_PUBLIC_API_URL` (default `http://localhost:5078`) and supplies the `X-User-Id` header.
- Otherwise the same functions return hard-coded `sampleRooms`, `sampleOffices`, `sampleBookings` and fixed availability slots; `create*` calls succeed locally but produce no persistent state.

Both Next.js apps read the same environment variables; `.env.local` files are git-ignored and must be recreated after `setup`.

The API only accepts the two localhost origins listed above; changing the frontend port requires a matching CORS update or a new `.env.local` value.
