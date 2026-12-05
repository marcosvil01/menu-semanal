// Precio de una ficha de producto a partir de su JSON-LD (schema.org).

export interface PrecioPagina {
  euros: number;
  gtin?: string;
  nombre?: string;
}

type Nodo = Record<string, unknown>;

const esNodo = (v: unknown): v is Nodo => typeof v === 'object' && v !== null && !Array.isArray(v);
const aLista = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
const tiene = (n: Nodo, tipo: string) => aLista(n['@type']).includes(tipo);

// Aplana un bloque: objeto, array o @graph.
function nodos(v: unknown): Nodo[] {
  if (Array.isArray(v)) return v.flatMap(nodos);
  if (!esNodo(v)) return [];
  return [v, ...nodos(v['@graph'])];
}

function aEuros(v: unknown): number | null {
  let n = NaN;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    const t = v.trim();
    // Con coma, el punto son miles ("1.234,50"); sin coma, el punto es decimal ("4.45").
    n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  }
  return Number.isFinite(n) && n > 0 ? n : null;
}

function bloques(html: string): unknown[] {
  const salida: unknown[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\btype\s*=\s*(["'])application\/ld\+json\1/i.test(m[1])) continue;
    try {
      salida.push(JSON.parse(m[2]));
    } catch {
      // Bloque con JSON roto: se salta.
    }
  }
  return salida;
}

function preciosDe(producto: Nodo): number[] {
  const precios: number[] = [];
  for (const o of aLista(producto.offers)) {
    if (!esNodo(o) || o.priceCurrency !== 'EUR') continue;
    const bruto = tiene(o, 'Offer') ? o.price : tiene(o, 'AggregateOffer') ? o.lowPrice : undefined;
    const euros = aEuros(bruto);
    if (euros !== null) precios.push(euros);
  }
  return precios;
}

export function extraerPrecio(html: string): PrecioPagina | null {
  const hallados = bloques(html)
    .flatMap(nodos)
    .filter((n) => tiene(n, 'Product'))
    .map((producto) => ({ producto, precios: preciosDe(producto) }))
    .filter((h) => h.precios.length > 0);
  const distintos = new Set(hallados.flatMap((h) => h.precios));
  if (distintos.size !== 1) return null; // ninguno, o varios precios distintos
  const { producto } = hallados[0];
  const gtin = producto.gtin13 ?? producto.gtin;
  const resultado: PrecioPagina = { euros: [...distintos][0] };
  if (typeof gtin === 'string') resultado.gtin = gtin;
  if (typeof producto.name === 'string') resultado.nombre = producto.name;
  return resultado;
}
