import { necesidades, type Cadena, type Catalogo, type Compra, type Oferta } from '../../core';
import { CADENA_NOMBRE } from '../textos';
import { sinHuerfanos } from './despensa';
import type { EstadoApp } from './estado';

export interface LineaCompra { id: string; texto: string; detalle: string; euros: number | null }
export interface SeccionCompra { seccion: string; items: LineaCompra[] }
/** Lo que se compra en un súper; `cadena: null` es lo que no tiene precio y no se sabe dónde comprar. */
export interface GrupoSuper { cadena: Cadena | null; secciones: SeccionCompra[] }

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

type Etiquetada = { seccion: string; cadena: Cadena | null; item: LineaCompra };

/** Una línea por envase, con su sección y la cadena del envase (null si no tiene precio). `id` es estable mientras la compra no cambie: sirve para tachar. */
function etiquetadas(compra: Compra[], cat: Catalogo): Etiquetada[] {
  const ingredientes = new Map(cat.ingredientes.map((i) => [i.id, i]));
  const productos = new Map(cat.productos.map((p) => [p.id, p]));
  const salida: Etiquetada[] = [];
  for (const c of compra) {
    const ing = ingredientes.get(c.ingrediente);
    const nombre = ing?.nombre ?? c.ingrediente, unidad = ing?.unidad ?? 'ud';
    const seccion = ing?.seccion ?? 'otros';
    if (c.sinPrecio || c.envases.length === 0) {
      salida.push({ seccion, cadena: null, item: { id: `${c.ingrediente}:0`, texto: `${nombre} ${cantidadConUnidad(c.necesidad, unidad)}`, detalle: 'sin precio', euros: null } });
      continue;
    }
    c.envases.forEach((e, i) => salida.push({
      seccion, cadena: e.oferta.cadena,
      item: {
        id: `${c.ingrediente}:${i}`,
        texto: `${sinCantidad(productos.get(e.oferta.producto)?.nombre ?? nombre)} ${cantidadConUnidad(e.oferta.cantidad, unidad)} × ${e.unidades}`,
        detalle: `usas ${cantidadConUnidad(c.necesidad, unidad)} · ${fuente(e.oferta)}`,
        euros: e.oferta.euros * e.unidades,
      },
    }));
  }
  return salida;
}

function porSecciones(lista: Etiquetada[]): SeccionCompra[] {
  const secciones = new Map<string, LineaCompra[]>();
  for (const { seccion, item } of lista) secciones.set(seccion, [...(secciones.get(seccion) ?? []), item]);
  return [...secciones].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([seccion, items]) => ({ seccion, items }));
}

/** Líneas por sección (orden alfabético), una por envase. */
export const lineas = (compra: Compra[], cat: Catalogo): SeccionCompra[] => porSecciones(etiquetadas(compra, cat));

/** Lo mismo, pero antes por súper: primero los de `orden`, luego cualquier otro, y al final lo que no tiene precio. */
export function lineasPorSuper(compra: Compra[], cat: Catalogo, orden: Cadena[]): GrupoSuper[] {
  const todas = etiquetadas(compra, cat);
  const cadenas = [...orden, ...new Set(todas.flatMap((l) => (l.cadena && !orden.includes(l.cadena) ? [l.cadena] : [])))];
  return [...cadenas, null]
    .map((cadena) => ({ cadena, secciones: porSecciones(todas.filter((l) => l.cadena === cadena)) }))
    .filter((g) => g.secciones.length > 0);
}

/** Hay compra, pero ninguna línea tiene precio: el total sería un 0,00 € engañoso. */
export const sinPrecios = (compra: Compra[]): boolean => compra.length > 0 && compra.every((c) => c.sinPrecio || c.euros === null);

const bloque = (s: SeccionCompra) => [mayuscula(s.seccion), ...s.items.map((i) => `- ${i.texto}`)].join('\n');

/** Texto para copiar. Con `supers` (los de la semana, si son más de uno) va agrupado por súper: «En Aldi», «En Carrefour»… */
export function textoLista(compra: Compra[], cat: Catalogo, supers?: Cadena[]): string {
  const cuerpo = supers
    ? lineasPorSuper(compra, cat, supers).flatMap((g) => [g.cadena ? `En ${CADENA_NOMBRE[g.cadena]}` : 'Sin precio', ...g.secciones.map(bloque)])
    : lineas(compra, cat).map(bloque);
  return ['Lista de la compra', ...cuerpo].join('\n\n');
}

/**
 * Despensa tras comprar: lo que la semana gasta de ella se resta y lo que sobra de cada envase se suma
 * (`max(0, despensa − consumo) + sobrante`); la semana queda como comprada. Hacerlo dos veces es lo mismo que una.
 * Los básicos solo cuentan si la despensa dice 0 explícitamente, igual que en el núcleo. Lo que queda en 0 se quita, salvo ese 0 explícito.
 */
export function despensaTrasCompra(e: EstadoApp, cat: Catalogo): EstadoApp {
  if (!e.semana || e.semana.comprada) return e;
  const ceros = Object.fromEntries(Object.entries(e.despensa).filter(([, n]) => n === 0));
  const consumo = necesidades(e.semana.resultado.comidas, cat, ceros); // con la despensa a 0, "falta" es el consumo bruto
  const sobrante: Record<string, number> = {};
  for (const c of e.semana.resultado.compra) sobrante[c.ingrediente] = Math.max(0, Math.round(c.sobrante));
  const despensa = { ...e.despensa };
  for (const id of new Set([...Object.keys(consumo), ...Object.keys(sobrante)])) {
    const n = Math.max(0, (e.despensa[id] ?? 0) - (consumo[id] ?? 0)) + (sobrante[id] ?? 0);
    if (n > 0 || e.despensa[id] === 0) despensa[id] = n;
    else delete despensa[id];
  }
  return sinHuerfanos({ ...e, despensa, semana: { ...e.semana, comprada: true } });
}
