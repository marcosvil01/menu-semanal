import type { Catalogo, ComidaPlan, Persona, Receta } from '../../core';
import { DIAS } from '../textos';
import type { Clave } from './estado';
import { cantidadConUnidad } from './lista';

export const claveDe = (c: ComidaPlan) => `${c.dia}-${c.franja}` as Clave;

export interface VistaReceta {
  receta: Receta;
  raciones: number;
  ingredientes: { texto: string; cantidad: string }[];
  variantes: { persona: string; cambios: string[] }[];
}

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const diaDe = (d: number) => minuscula(DIAS[d] ?? '');
/** "1,5": coma decimal y como mucho dos decimales. */
export const num = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

/** Si la comida es de una tanda: las sobras (no se cocina) o la que cocina por las dos (cuánto y para cuándo). */
export function tandaDe(comida: ComidaPlan, comidas: ComidaPlan[]): { sobras: boolean; texto: string } | null {
  if (comida.sobrasDe) return { sobras: true, texto: `Son las sobras del ${diaDe(comida.sobrasDe.dia)}: no hay que cocinar.` };
  const sobras = comidas.find((c) => c.sobrasDe?.dia === comida.dia && c.sobrasDe.franja === comida.franja);
  if (!sobras) return null;
  const raciones = (c: ComidaPlan) => c.comensales.reduce((t, m) => t + m.racion, 0);
  return { sobras: false, texto: `Cocina ${num(raciones(comida))} raciones: ${num(raciones(sobras))} son para el ${diaDe(sobras.dia)}.` };
}

/** Receta de una comida con las cantidades para todos sus comensales y lo que cambia en cada variante. `null` si la receta ya no está en el catálogo. */
export function vistaReceta(comida: ComidaPlan, cat: Catalogo, personas: Persona[]): VistaReceta | null {
  const receta = cat.recetas.find((r) => r.id === comida.receta);
  if (!receta) return null;
  const ingredientes = new Map(cat.ingredientes.map((i) => [i.id, i]));
  const nombre = (id: string) => ingredientes.get(id)?.nombre ?? id;
  const raciones = comida.comensales.reduce((s, m) => s + m.racion, 0);
  const variantes = comida.comensales.flatMap((m) => {
    if (m.variante === 'base') return [];
    const v = receta.variantes?.find((x) => x.id === m.variante);
    const quien = personas.find((p) => p.id === m.persona)?.nombre ?? m.persona;
    const cambios = Object.entries(v?.sustituye ?? {}).map(([de, a]) => `Para ${quien}: ${minuscula(nombre(a))} en lugar de ${minuscula(nombre(de))}`);
    return cambios.length ? [{ persona: quien, cambios }] : [];
  });
  return {
    receta,
    raciones,
    ingredientes: receta.ingredientes.map((l) => ({
      texto: nombre(l.ingrediente) + (l.opcional ? ' (opcional)' : ''),
      cantidad: cantidadConUnidad(l.cantidadPorRacion * raciones, ingredientes.get(l.ingrediente)?.unidad ?? 'ud'),
    })),
    variantes,
  };
}
