import type { Catalogo, Compra, Oferta } from '../../core';
import type { EstadoApp } from './estado';

export interface LineaCompra { id: string; texto: string; detalle: string; euros: number | null }
export interface SeccionCompra { seccion: string; items: LineaCompra[] }

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
/** "500 g", "1,5 kg", "1 l", "6 ud". */
export function cantidadConUnidad(n: number, unidad: 'g' | 'ml' | 'ud'): string {
  if (unidad === 'g') return n >= 1000 ? `${num(n / 1000)} kg` : `${num(n)} g`;
  if (unidad === 'ml') return n >= 1000 ? `${num(n / 1000)} l` : `${num(n)} ml`;
  return `${num(n)} ud`;
}

// Los nombres del catálogo ya acaban en su cantidad ("Sal 1000 g"): se quita para escribirla con el formato de la lista.
const sinCantidad = (nombre: string) => nombre.replace(/\s+\d+([.,]\d+)?\s*(kg|g|ml|l|ud)$/, '');

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function fuente(o: Oferta): string {
  const base = o.fuente === 'usuario' ? 'precio tuyo'
    : o.fuente === 'lector' ? (/^\d{4}-\d{2}-\d{2}$/.test(o.fecha) ? `leído el ${o.fecha.slice(8, 10)}/${o.fecha.slice(5, 7)}` : 'leído')
      : o.fuente;
  return o.antiguo ? `${base} (de hace más de 3 semanas)` : base;
}

/** Líneas por sección (orden alfabético), una por envase. `id` es estable mientras la compra no cambie: sirve para tachar. */
export function lineas(compra: Compra[], cat: Catalogo): SeccionCompra[] {
  const ingredientes = new Map(cat.ingredientes.map((i) => [i.id, i]));
  const productos = new Map(cat.productos.map((p) => [p.id, p]));
  const secciones = new Map<string, LineaCompra[]>();
  for (const c of compra) {
    const ing = ingredientes.get(c.ingrediente);
    const nombre = ing?.nombre ?? c.ingrediente, unidad = ing?.unidad ?? 'ud';
    const items = secciones.get(ing?.seccion ?? 'otros') ?? [];
    secciones.set(ing?.seccion ?? 'otros', items);
    if (c.sinPrecio || c.envases.length === 0) {
      items.push({ id: `${c.ingrediente}:0`, texto: `${nombre} ${cantidadConUnidad(c.necesidad, unidad)}`, detalle: 'sin precio', euros: null });
      continue;
    }
    c.envases.forEach((e, i) => items.push({
      id: `${c.ingrediente}:${i}`,
      texto: `${sinCantidad(productos.get(e.oferta.producto)?.nombre ?? nombre)} ${cantidadConUnidad(e.oferta.cantidad, unidad)} × ${e.unidades}`,
      detalle: `usas ${cantidadConUnidad(c.necesidad, unidad)} · ${fuente(e.oferta)}`,
      euros: e.oferta.euros * e.unidades,
    }));
  }
  return [...secciones].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([seccion, items]) => ({ seccion, items }));
}

export function textoLista(compra: Compra[], cat: Catalogo): string {
  const cuerpo = lineas(compra, cat).map((s) => [mayuscula(s.seccion), ...s.items.map((i) => `- ${i.texto}`)].join('\n'));
  return ['Lista de la compra', ...cuerpo].join('\n\n');
}

/** Suma el sobrante de cada línea a la despensa y marca la semana como comprada. Hacerlo dos veces es lo mismo que una. */
export function despensaTrasCompra(e: EstadoApp): EstadoApp {
  if (!e.semana || e.semana.comprada) return e;
  const despensa = { ...e.despensa };
  for (const c of e.semana.resultado.compra) {
    const extra = Math.round(c.sobrante);
    if (extra > 0) despensa[c.ingrediente] = (despensa[c.ingrediente] ?? 0) + extra;
  }
  return { ...e, despensa, semana: { ...e.semana, comprada: true } };
}
