/** Importe escrito a mano: acepta $ y comas. null si no es un número. */
export function parseClaim(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : null;
}
