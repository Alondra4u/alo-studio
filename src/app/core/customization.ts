/** Deja solo letras, números y espacios, sin espacios repetidos ni al inicio o al final. */
export function normalizeCustomText(value: string): string {
  return value
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Teclas de un nombre: una por cada letra o número, sin contar espacios. */
export function countKeys(text: string): number {
  return Array.from(text.replace(/\s/g, '')).length;
}

/** Identificador de una fila: el mismo producto con otro nombre o presentación es otra fila. */
export function cartLineKey(
  productId: number,
  customText: string | null,
  variantId: string | null = null,
): string {
  return `${productId}|${(customText ?? '').toLocaleLowerCase('es')}|${variantId ?? ''}`;
}