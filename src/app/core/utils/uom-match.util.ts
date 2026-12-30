/** Formas de escribir cada unidad; la primera es la del catálogo. */
const UOM_ALIASES: readonly string[][] = [
  ['kilo', 'kg', 'kgs', 'kilos', 'kilogramo', 'kilogramos', 'k'],
  ['gramo', 'g', 'gr', 'grs', 'gramos'],
  ['libra', 'lb', 'lbs', 'libras'],
  ['litro', 'l', 'lt', 'lts', 'litros'],
  ['galon', 'gal', 'galones'],
  ['pieza', 'pz', 'pza', 'pzas', 'pzs', 'piezas', 'unidad', 'unidades', 'und'],
  ['caja', 'cj', 'cja', 'cjas', 'cajas'],
  ['paquete', 'paq', 'paqs', 'pq', 'paquetes'],
  ['mazo', 'mazos', 'manojo', 'manojos', 'mjo'],
  ['docena', 'doc', 'docenas', 'dz'],
  ['saco', 'sacos', 'costal', 'costales'],
  ['bulto', 'bultos', 'bto'],
  ['bolsa', 'bolsas', 'bol'],
  ['canasta', 'canastas'],
  ['bote', 'botes'],
  ['botella', 'botellas'],
  ['frasco', 'frascos'],
  ['lata', 'latas'],
  ['cubeta', 'cubetas'],
];

function canonical(value: unknown): string {
  const text = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return UOM_ALIASES.find((names) => names.includes(text))?.[0] ?? text;
}

/** Unidad del producto que corresponde a lo escrito («kgs» → Kilo). undefined si el producto no la tiene. */
export function findUomByText<T extends { uom_name?: string | null; name?: string | null }>(
  uoms: readonly T[] | null | undefined,
  text: string | null | undefined,
): T | undefined {
  const wanted = canonical(text);
  if (!wanted) return undefined;
  return (uoms ?? []).find((uom) => canonical(uom.uom_name || uom.name) === wanted);
}
