import { type Booking, hoursUntilStart } from "./bookings.ts";
import { type Grosze, percentOf } from "./money.ts";

export interface RefundDecision {
  bookingId: string;
  amount: Grosze;
  percent: number;
  reason: string;
}

/**
 * Polityka zwrotów dla klientów indywidualnych:
 * - co najmniej 48 h przed startem: 100%
 * - od 24 do 48 h przed startem: 50%
 * - mniej niż 24 h przed startem: 0%
 * Rezerwacje firmowe rozlicza dział sprzedaży, tu zawsze 0%.
 */
export function calculateRefund(booking: Booking, now: Date): RefundDecision {
  if (booking.status === "cancelled") {
    throw new Error(`Rezerwacja ${booking.id} została już anulowana`);
  }

  if (booking.corporate) {
    return decision(booking, 0, "rezerwacja firmowa – rozliczenie wg umowy");
  }

  const hours = hoursUntilStart(booking, now);

  if (hours >= 48) {
    return decision(booking, 100, "anulowanie co najmniej 48 h przed startem");
  }
  if (hours >= 24) {
    return decision(booking, 50, "anulowanie od 24 do 48 h przed startem");
  }
  return decision(booking, 0, "anulowanie mniej niż 24 h przed startem");
}

function decision(booking: Booking, percent: number, reason: string): RefundDecision {
  return {
    bookingId: booking.id,
    amount: percentOf(booking.price, percent),
    percent,
    reason,
  };
}
