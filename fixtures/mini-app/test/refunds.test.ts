import { test } from "node:test";
import assert from "node:assert/strict";
import type { Booking } from "../src/bookings.ts";
import { calculateRefund } from "../src/refunds.ts";

const now = new Date("2026-03-10T10:00:00Z");

function booking(hoursAhead: number, overrides: Partial<Booking> = {}): Booking {
  const startsAt = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);
  return {
    id: "b-1",
    roomId: "sala-a",
    customerId: "c-1",
    startsAt,
    endsAt: new Date(startsAt.getTime() + 2 * 60 * 60 * 1000),
    price: 40000,
    status: "confirmed",
    corporate: false,
    ...overrides,
  };
}

test("pełny zwrot co najmniej 48 h przed startem", () => {
  assert.equal(calculateRefund(booking(72), now).amount, 40000);
});

test("połowa zwrotu między 24 a 48 h", () => {
  assert.equal(calculateRefund(booking(30), now).amount, 20000);
});

test("brak zwrotu poniżej 24 h", () => {
  assert.equal(calculateRefund(booking(5), now).amount, 0);
});

test("rezerwacja firmowa bez zwrotu", () => {
  assert.equal(calculateRefund(booking(72, { corporate: true }), now).amount, 0);
});

test("anulowanej rezerwacji nie da się rozliczyć drugi raz", () => {
  assert.throws(() => calculateRefund(booking(72, { status: "cancelled" }), now));
});
