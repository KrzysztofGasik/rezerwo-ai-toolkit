/** Kwoty trzymamy w groszach, żeby uniknąć błędów zmiennoprzecinkowych. */
export type Grosze = number;

export function fromPln(pln: number): Grosze {
  return Math.round(pln * 100);
}

export function toPln(amount: Grosze): string {
  return (amount / 100).toFixed(2) + " zł";
}

/** Procent z kwoty, zaokrąglony w dół do pełnego grosza. */
export function percentOf(amount: Grosze, percent: number): Grosze {
  return Math.floor((amount * percent) / 100);
}
