---
type: reference
title: API Endpoints
description: Catalog of every HTTP route exposed by the Rezerwo API, including method, path, serving controller/handler, and request/response types with their source locations.
tags: [api, http, routes, reference]
verified:
  - by: openwiki/0.7.2
    at: 2026-12-07T19:13:30.726Z
sources:
  - id: openwiki-source-1f26bb5533fbb4877a0930f4
    resource: repo://api/src/Rezerwo.Api/Billing/BillingController.cs
  - id: openwiki-source-e8e652a2ff84d4a7317a98f5
    resource: repo://api/src/Rezerwo.Api/Bookings/BookingModels.cs
  - id: openwiki-source-a435ad568039c0c32bf52cb3
    resource: repo://api/src/Rezerwo.Api/Bookings/BookingsController.cs
  - id: openwiki-source-86cf3099e8aafceeff6e60ef
    resource: repo://api/src/Rezerwo.Api/Maintenance/MaintenanceController.cs
  - id: openwiki-source-524133560636f4f17eb96d94
    resource: repo://api/src/Rezerwo.Api/OfficesController.cs
  - id: openwiki-source-8416159971e185e20f0d5f0c
    resource: repo://api/src/Rezerwo.Api/Program.cs
  - id: openwiki-source-5d856f4f0cdb8fe9ae5eb7c1
    resource: repo://api/src/Rezerwo.Api/Rooms/AdminRoomsController.cs
  - id: openwiki-source-e025aabc180620ff1b13a6dc
    resource: repo://api/src/Rezerwo.Api/Rooms/RoomModels.cs
generated: { by: "openwiki/0.7.2", at: "2026-12-07T19:13:30.726Z" }
---

The API is implemented with ASP.NET Core controllers mapped via `MapControllers()` in [Program.cs](../api/src/Rezerwo.Api/Program.cs). All routes are defined with attribute routing.

## Offices

- `GET /offices`
  - Handler: `OfficesController.List` in [OfficesController.cs](../api/src/Rezerwo.Api/OfficesController.cs)
  - Response: `IEnumerable<Office>` defined in [RoomModels.cs](../api/src/Rezerwo.Api/Rooms/RoomModels.cs)

## Bookings

All booking routes require authentication (`[Authorize]`).

- `POST /bookings`
  - Handler: `BookingsController.Create` in [BookingsController.cs](../api/src/Rezerwo.Api/Bookings/BookingsController.cs)
  - Request: `CreateBookingRequest` in [BookingModels.cs](../api/src/Rezerwo.Api/Bookings/BookingModels.cs)
  - Response: 201 with `Booking` on success; error payload on failure

- `GET /bookings`
  - Handler: `BookingsController.List` in [BookingsController.cs](../api/src/Rezerwo.Api/Bookings/BookingsController.cs)
  - Query: `?mine=true|false` (default false)
  - Response: `IEnumerable<Booking>` or filtered objects (visibility rules applied in handler)

- `GET /bookings/{id:int}`
  - Handler: `BookingsController.Get` in [BookingsController.cs](../api/src/Rezerwo.Api/Bookings/BookingsController.cs)
  - Response: `Booking` or 404

- `PUT /bookings/{id:int}`
  - Handler: `BookingsController.Update` in [BookingsController.cs](../api/src/Rezerwo.Api/Bookings/BookingsController.cs)
  - Request: `UpdateBookingRequest` in [BookingModels.cs](../api/src/Rezerwo.Api/Bookings/BookingModels.cs)
  - Response: `Booking` on success; error payload on failure

## Rooms

- `GET /rooms`
  - Handler: `RoomsController.List` in [RoomsController.cs](../api/src/Rezerwo.Api/Rooms/RoomsController.cs)
  - Query: `?officeId={int}&equipment={string}`
  - Response: `IEnumerable<Room>` defined in [RoomModels.cs](../api/src/Rezerwo.Api/Rooms/RoomModels.cs)

- `GET /rooms/{id:int}/availability`
  - Handler: `RoomsController.Availability` in [RoomsController.cs](../api/src/Rezerwo.Api/Rooms/RoomsController.cs)
  - Query: `?date={DateOnly}`
  - Response: array of `{ startsAtUtc, endsAtUtc }` or 404

## Admin Rooms

All admin room routes require `office_manager` or `admin` role.

- `POST /admin/rooms`
  - Handler: `AdminRoomsController.Create` in [AdminRoomsController.cs](../api/src/Rezerwo.Api/Rooms/AdminRoomsController.cs)
  - Request: `RoomRequest` in [RoomModels.cs](../api/src/Rezerwo.Api/Rooms/RoomModels.cs)
  - Response: `{ id }` or 403

- `PUT /admin/rooms/{id:int}`
  - Handler: `AdminRoomsController.Update` in [AdminRoomsController.cs](../api/src/Rezerwo.Api/Rooms/AdminRoomsController.cs)
  - Request: `RoomRequest` in [RoomModels.cs](../api/src/Rezerwo.Api/Rooms/RoomModels.cs)
  - Response: 204 on success, 404, or 403

## Billing

All billing routes require `admin` role.

- `POST /billing/{month}/run`
  - Handler: `BillingController.Run` in [BillingController.cs](../api/src/Rezerwo.Api/Billing/BillingController.cs)
  - Response: result of `BillingMgr.Run`

- `GET /billing/{month}`
  - Handler: `BillingController.Get` in [BillingController.cs](../api/src/Rezerwo.Api/Billing/BillingController.cs)
  - Response: billing data or 404

## Maintenance

All maintenance routes require `admin` role.

- `POST /maintenance/anonymize`
  - Handler: `MaintenanceController.Anonymize` in [MaintenanceController.cs](../api/src/Rezerwo.Api/Maintenance/MaintenanceController.cs)
  - Response: `{ anonymized: int }`
