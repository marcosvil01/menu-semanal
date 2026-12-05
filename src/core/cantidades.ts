import { ingredientesDeReceta } from './alergenos';
import type { Catalogo, Franja } from './types';

/** Ración relativa a un adulto según la edad. */
export function racionPorEdad(edad: number): number {
  return edad < 4 ? 0.5 : edad < 9 ? 0.7 : edad < 14 ? 0.85 : 1;
}

export interface ComidaPlan {
  dia: number;
  franja: Franja;
  receta: string;
  comensales: { persona: string; variante: string | 'base'; racion: number }[];
  sobrasDe?: { dia: number; franja: Franja };
}

/** ¿Hay que comprar este ingrediente? Los básicos se dan por tenidos salvo que la despensa diga 0 explícitamente. */
export const seCompra = (id: string, basicos: Set<string>, despensa: Record<string, number>) => !basicos.has(id) || despensa[id] === 0;

/**
 * Cantidad a comprar por ingrediente (en su unidad). Los básicos se dan por tenidos salvo despensa[id] === 0.
 * Las líneas opcionales cuentan. Una variante desconocida lanza: nunca se cae en silencio a la base.
 */
export function necesidades(comidas: ComidaPlan[], cat: Catalogo, despensa: Record<string, number>): Record<string, number> {
  const recetas = new Map(cat.recetas.map((r) => [r.id, r]));
  const basicos = new Set(cat.ingredientes.filter((i) => i.basico).map((i) => i.id));
  const total: Record<string, number> = {};
  for (const c of comidas) {
    if (c.sobrasDe) continue; // ya se cocinó
    const r = recetas.get(c.receta);
    if (!r) throw new Error(`comida del día ${c.dia}: receta '${c.receta}' no existe en el catálogo`);
    for (const p of c.comensales) {
      const v = p.variante === 'base' ? undefined : r.variantes?.find((x) => x.id === p.variante);
      if (p.variante !== 'base' && !v) throw new Error(`receta ${r.id}: variante '${p.variante}' no existe`);
      const ings = ingredientesDeReceta(r, cat, v);
      r.ingredientes.forEach((l, i) => {
        const id = ings[i].id;
        total[id] = (total[id] ?? 0) + l.cantidadPorRacion * p.racion;
      });
    }
  }
  const out: Record<string, number> = {};
  for (const [id, cant] of Object.entries(total)) {
    if (!seCompra(id, basicos, despensa)) continue;
    const falta = Math.max(0, cant - (despensa[id] ?? 0));
    if (falta > 0) out[id] = falta;
  }
  return out;
}
