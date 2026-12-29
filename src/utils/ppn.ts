/**
 * A bill below this amount is paid with PPN included, and Gatra remits the PPN.
 * Mirrors `helpers.InclusivePPN` in the backend.
 */
export const PPN_THRESHOLD = 10_000_000;
const PPN_RATE = 11;

/** PPN contained in a bill that already includes it (nilai x 11/111); 0 from the threshold up. */
export const inclusivePPN = (nilai: number) =>
  nilai > 0 && nilai < PPN_THRESHOLD ? Math.round((nilai * PPN_RATE) / (100 + PPN_RATE)) : 0;
