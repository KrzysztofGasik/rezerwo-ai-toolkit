---
type: quickstart
title: Quickstart
description: Requirements, setup, running the Rezerwo API and frontends (ports 3000/3001/5078), default mode, check command and neighboring repositories.
tags: [quickstart, setup, deployment]
sources:
  - id: openwiki-source-1004bbe8cfc37c66935e84a2
    resource: repo://check.sh
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-9005c3a4fb20b3672372b9c0
    resource: repo://setup.sh
generated: { by: "openwiki/0.7.2", at: "2026-12-05T23:35:02.131Z" }
verified:
  - by: openwiki/0.7.2
    at: 2026-12-07T19:13:30.726Z
---

# Quickstart

Rezerwo is a practice repository for a room booking application for offices in Warsaw and Lisbon. It contains an independent `api/` service and `web/` frontend.

## Requirements

| Part | Requirement | How to check |
|---|---|---|
| Both | Git | `git --version` |
| `api/` | .NET SDK 10 with .NET 10 and ASP.NET Core 10 runtimes | `dotnet --list-sdks` shows `10.x` |
| `web/` | Node.js 22 or later, npm | `node --version` shows at least `v22` |

No Docker or administrator rights needed. Data is stored in SQLite files. The `setup` and `check` scripts verify requirements.

## Setup

All commands from the `app/` directory.

```bash
./setup.sh all
```

Or for a selected part: `api` or `web`.

`setup` downloads packages, builds the project and initializes databases.

## Check

```bash
./check.sh all
```

## Running the application

### Default mode (frontend with sample data)

Does not require the API or .NET. The package `web/packages/api-client` returns data built into the code.

```bash
cd web
npm run dev
```

Employee app: http://localhost:3000

Office manager panel (second terminal):

```bash
cd web
npm run dev --workspace @rezerwo/admin -- -p 3001
```

Dashboard: http://localhost:3001

### API

```bash
dotnet run --project api/src/Rezerwo.Api
```

The service listens at http://localhost:5078.

### Frontend connected to the API

See `README.md` for connection details.

## Neighboring repositories

Three repositories cloned side by side:

- current repository `rezerwo-app`
- `rezerwo-e2e`
- `rezerwo-reports`

