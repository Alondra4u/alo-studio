/** Minúsculas y sin acentos, para que "lampara" encuentre "Lámpara". */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}