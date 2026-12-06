import { leerPreciosPersonales, type Catalogo, type Cadena, type Ingrediente, type Oferta, type PrecioLector, type PrecioUsuario } from '../../core';
import { euros } from '../textos';
import type { EstadoApp } from './estado';
import { cantidadConUnidad } from './lista';

const MAX_EUROS = 1000; // el mismo tope que validan el estado y el archivo del lector
const MAX_ENVASE = 1_000_000;

/** Euros escritos a mano ("1,35", "1.35", "2"): mayor que 0, menos de 1000 y a lo sumo 2 decimales. */
export function leerEuros(texto: string): number | null {
  const t = texto.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n < MAX_EUROS ? n : null;
}

/** Cantidad del envase en la unidad del ingrediente: mayor que 0 (entero en `ud`), con coma o punto. Error en español si no vale. */
export function leerEnvase(texto: string, unidad: Ingrediente['unidad']): { n: number } | { error: string } {
  const t = texto.trim().replace(',', '.');
  if (unidad === 'ud' ? !/^\d+$/.test(t) : !/^\d+(\.\d+)?$/.test(t)) {
    return { error: unidad === 'ud' ? 'Escribe un número entero mayor que 0.' : 'Escribe un número mayor que 0.' };
  }
  const n = Number(t);
  if (!(n > 0)) return { error: unidad === 'ud' ? 'Escribe un número entero mayor que 0.' : 'Escribe un número mayor que 0.' };
  return n < MAX_ENVASE ? { n } : { error: 'Ese número es demasiado grande.' };
}

const mismo = (cadena: Cadena, ingrediente: string) => (p: PrecioUsuario) => p.cadena === cadena && p.ingrediente === ingrediente;

/** Tu precio de un ingrediente en una cadena sustituye al que hubiera. */
export const guardarPrecioUsuario = (e: EstadoApp, p: PrecioUsuario): EstadoApp =>
  ({ ...e, preciosUsuario: [...e.preciosUsuario.filter((x) => !mismo(p.cadena, p.ingrediente)(x)), p] });

export const quitarPrecioUsuario = (e: EstadoApp, cadena: Cadena, ingrediente: string): EstadoApp =>
  ({ ...e, preciosUsuario: e.preciosUsuario.filter((x) => !mismo(cadena, ingrediente)(x)) });

export const MSG_ARCHIVO_ILEGIBLE = 'No se ha podido leer el archivo.';

const FECHA_ISO = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
// El viaje de ida y vuelta por ISO descarta fechas imposibles que Date.parse acepta (2026-02-30).
const fechaReal = (f: string) => FECHA_ISO.test(f) && !Number.isNaN(Date.parse(f)) && new Date(Date.parse(f)).toISOString().slice(0, 10) === f;

/** Lee el texto del archivo del lector personal. `fecha` es la más reciente de los precios válidos que no sean de después de `hoy` ni de una fecha imposible. Nunca lanza. */
export function importarPreciosPersonales(texto: string, cat: Catalogo, hoy: string): { precios: PrecioLector[]; errores: string[]; fecha: string | null } {
  let datos: unknown;
  try { datos = JSON.parse(texto); } catch { return { precios: [], errores: [MSG_ARCHIVO_ILEGIBLE], fecha: null }; }
  const { precios, errores } = leerPreciosPersonales(datos, cat);
  if (precios.length === 0 && errores.length === 0) errores.push('El archivo no tiene precios.');
  const fecha = precios.reduce<string | null>((a, p) => (!fechaReal(p.fecha) || p.fecha > hoy || (a !== null && p.fecha <= a) ? a : p.fecha), null);
  // Con todas las fechas inservibles no se sabe de cuándo son: mejor no importar nada que dar por buenos precios sin fecha.
  if (precios.length > 0 && fecha === null) return { precios: [], errores: [...errores, 'Ninguno de los precios tiene una fecha válida: no se importa nada.'], fecha: null };
  return { precios, errores, fecha };
}

const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** "precio tuyo", "leído el 05/12", "estimado", "orientativo"; con " (antiguo)" si toca. */
export function textoFuente(o: Oferta): string {
  const base = o.fuente === 'usuario' ? 'precio tuyo'
    : o.fuente === 'lector' ? (FECHA.test(o.fecha) ? `leído el ${ddmm(o.fecha)}` : 'leído')
      : o.fuente;
  return o.antiguo ? `${base} (antiguo)` : base;
}

/** La oferta más barata por unidad, con su fuente: "1,70 € / 500 g · leído el 05/12". Sin ofertas, "sin precio". */
export function textoPrecio(ofertas: Oferta[], unidad: Ingrediente['unidad']): { texto: string; oferta: Oferta | null } {
  const oferta = ofertas.reduce<Oferta | null>((a, o) => (a === null || o.euros / o.cantidad < a.euros / a.cantidad ? o : a), null);
  return oferta
    ? { texto: `${euros(oferta.euros)} / ${cantidadConUnidad(oferta.cantidad, unidad)} · ${textoFuente(oferta)}`, oferta }
    : { texto: 'sin precio', oferta: null };
}

export const fechaCorta = (f: string): string => (FECHA.test(f) ? ddmm(f) : f);
