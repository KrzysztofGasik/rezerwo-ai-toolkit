# PRD — Rezerwo

## Purpose

Rezerwo is an internal application for a company with offices in Warsaw and Lisbon. Employees use it to book meeting rooms, and the company allocates room costs to cost centers.

## Users

- **Employees** find available rooms, book them, and change or cancel their own bookings.
- **Office managers** manage the rooms in their office and can change or cancel any booking in that office.
- **Administrators** have access to all offices, run monthly billing and anonymize inactive accounts.

## Main flows

1. An employee selects an office, browses rooms with their capacity and equipment, checks room availability on a selected day and books a time slot.
2. An employee can see their upcoming and past bookings and can cancel bookings.
3. An office manager browses their office's rooms and bookings, and adds and edits rooms.
4. An administrator runs cost-center billing once a month.

## Scope

- API for bookings, room availability, permissions and monthly billing.
- Employee app and office manager dashboard.
- Two offices in different time zones; times always refer to the room's office.
- Booking cost is based on the room's hourly rate, in grosz.

## Out of scope

Company sign-in (replaced locally by a development header), payments, email notifications, a mobile app, calendar integrations and production deployment.

## Domain rules

Bookings for the same room do not overlap and must fit within the office's working hours and the room's capacity. Only authorized people can see booking details. Personal data for inactive accounts is anonymized.
The full rules, including thresholds and exceptions, are in `context/foundation/zlote-reguly.md`.

## Success criteria

- An employee can book a room in less than a minute.
- Monthly billing matches the bookings without manual adjustments.
- A change to the API or UI has a test and passes `./check.sh`.
