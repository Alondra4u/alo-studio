export const MAX_QUANTITY = 999;

/** Asegura una cantidad entera entre 1 y MAX_QUANTITY. */
export function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.floor(value)));
}