---
type: concept
title: Data model
description: SQLite tables and columns with matching C# record types; schema, migrations and seed data locations.
tags: [data-model, sqlite, csharp]
verified:
  - by: openwiki/0.7.2
    at: 2026-12-07T19:13:30.726Z
sources:
  - id: openwiki-source-d7c79ae8f7afa19157296820
    resource: repo://api/db/migrations/001_init.up.sql
  - id: openwiki-source-8625dc282e5c3f88b1feaf66
    resource: repo://api/db/migrations/002_billing.up.sql
  - id: openwiki-source-e8e652a2ff84d4a7317a98f5
    resource: repo://api/src/Rezerwo.Api/Bookings/BookingModels.cs
  - id: openwiki-source-914834d5398bb7a3e196bd38
    resource: repo://api/src/Rezerwo.Api/Infrastructure/Db.cs
  - id: openwiki-source-8c4dee8b78aa47da96d0e0fe
    resource: repo://api/src/Rezerwo.Api/Infrastructure/SqliteExtensions.cs
  - id: openwiki-source-e025aabc180620ff1b13a6dc
    resource: repo://api/src/Rezerwo.Api/Rooms/RoomModels.cs
generated: { by: "openwiki/0.7.2", at: "2026-12-07T19:13:30.726Z" }
---

The SQLite schema is defined and evolved via migration scripts under `api/db/migrations/`. The `Db.MigrateAsync` method in `api/src/Rezerwo.Api/Infrastructure/Db.cs` applies `*.up.sql` files in lexical order and records applied versions in `schema_migrations`.

## Tables

### offices
Columns: id (INTEGER PRIMARY KEY), code (TEXT UNIQUE NOT NULL), name (TEXT NOT NULL), time_zone (TEXT NOT NULL), opens_at (TEXT NOT NULL), closes_at (TEXT NOT NULL).

C# type: `Office` record in `api/src/Rezerwo.Api/Rooms/RoomModels.cs`.

### cost_centers
Columns: id (INTEGER PRIMARY KEY), code (TEXT UNIQUE NOT NULL), name (TEXT NOT NULL).

### users
Columns: id (INTEGER PRIMARY KEY), email (TEXT NOT NULL), display_name (TEXT NOT NULL), role (TEXT NOT NULL), office_id (INTEGER NOT NULL REFERENCES offices), cost_center_id (INTEGER NOT NULL REFERENCES cost_centers), last_active_at (TEXT NOT NULL), anonymized_at (TEXT NULL).

### rooms
Columns: id (INTEGER PRIMARY KEY), office_id (INTEGER NOT NULL REFERENCES offices), name (TEXT NOT NULL), capacity (INTEGER NOT NULL), hourly_rate_minor (INTEGER NOT NULL), equipment (TEXT NULL), is_active (INTEGER NOT NULL DEFAULT 1).

C# type: `Room` record in `api/src/Rezerwo.Api/Rooms/RoomModels.cs`.

### bookings
Columns: id (INTEGER PRIMARY KEY), room_id (INTEGER NOT NULL REFERENCES rooms), organizer_id (INTEGER NOT NULL REFERENCES users), cost_center_id (INTEGER NOT NULL REFERENCES cost_centers), title (TEXT NOT NULL), attendees_count (INTEGER NOT NULL), starts_at_utc (TEXT NOT NULL), ends_at_utc (TEXT NOT NULL), status (TEXT NOT NULL), cost_minor (INTEGER NOT NULL), cancellation_fee_minor (INTEGER NOT NULL DEFAULT 0), created_at_utc (TEXT NOT NULL), cancelled_at_utc (TEXT NULL).

Index: `ix_bookings_room_time` on (room_id, starts_at_utc, ends_at_utc).

C# type: `Booking` record in `api/src/Rezerwo.Api/Bookings/BookingModels.cs`.

### billing_runs
Columns: id (INTEGER PRIMARY KEY), month (TEXT NOT NULL), created_at_utc (TEXT NOT NULL), created_by (INTEGER NOT NULL REFERENCES users).

### billing_lines
Columns: id (INTEGER PRIMARY KEY), run_id (INTEGER NOT NULL REFERENCES billing_runs), cost_center_id (INTEGER NOT NULL REFERENCES cost_centers), bookings_count (INTEGER NOT NULL), total_minor (INTEGER NOT NULL).

All timestamps are stored as TEXT; `SqliteDateTimeOffsetHandler` and `SqliteInt32Handler` type handlers in `api/src/Rezerwo.Api/Infrastructure/SqliteExtensions.cs` enable correct materialization via Dapper.

The `Db` class (`api/src/Rezerwo.Api/Infrastructure/Db.cs`) supplies the `SqliteConnection` used by services; connection strings reference `dev.db` or `prod.db` in the repository root. Seed data for development is applied by `setup.sh` (and `setup.ps1`).
