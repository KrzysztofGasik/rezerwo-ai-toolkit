import type { Grosze } from "./money.ts";

export type BookingStatus = "confirmed" | "cancelled";

export interface Booking {
  id: string;
  roomId: string;
  customerId: string;
  startsAt: Date;
  endsAt: Date;
  price: Grosze;
  status: BookingStatus;
  /** Rezerwacje firmowe mają osobną umowę i inną politykę zwrotów. */
  corporate: boolean;
}

export function hoursUntilStart(booking: Booking, now: Date): number {
  return (booking.startsAt.getTime() - now.getTime()) / (60 * 60 * 1000);
}

export function cancel(booking: Booking): Booking {
  if (booking.status === "cancelled") {
    throw new Error(`Rezerwacja ${booking.id} jest już anulowana`);
  }
  return { ...booking, status: "cancelled" };
}
