import loadHighs from 'highs';
import { necesidades, type ComidaPlan } from './cantidades';
import { REGLAS_DIETA, varianteParaPersona } from './dietas';
import { elegirEnvases, totalCompra, type Compra } from './envases';
import { construirModelo, type EntradaGenerador, type MapaVars } from './modelo';
import { ofertas } from './precios';
import type { Franja } from './types';

export type Resultado =
  | { ok: true; comidas: ComidaPlan[]; compra: Compra[]; euros: number; costeIncompleto: boolean; avisos: string[] }
  | { ok: false; motivo: 'presupuesto'; minimo: number }
  | { ok: false; motivo: 'pocas_recetas'; franja: Franja; disponibles: number; necesarias: number }
  | { ok: false; motivo: 'error'; detalle: string };

const highsListo = loadHighs(); // se carga una sola vez
highsListo.catch(() => {}); // si falla la carga, no tumba el proceso al importar: lo lanza generarSemana
const LIMITE_REINTENTO = 4;
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const ORDEN_FRANJA: Record<Franja, number> = { desayuno: 0, comida: 1, cena: 2 };

type Solucion =
  | { estado: 'ok'; vars: MapaVars; elegidas: string[] }
  | { estado: 'infactible' }
  | { estado: 'error'; detalle: string };

/** Resuelve el MILP de la semana; si se agota el tiempo sin ninguna solución, reintenta una vez con más tiempo. */
async function resolver(e: EntradaGenerador, limiteSegundos: number): Promise<Solucion> {
  const highs = await highsListo;
  const { lp, vars } = construirModelo(e);
  for (const time_limit of [limiteSegundos, LIMITE_REINTENTO]) {
    const r = highs.solve(lp, { output_flag: false, time_limit });
    if (r.Status === 'Empty') return { estado: 'ok', vars, elegidas: [] }; // ningún hueco tiene recetas posibles
    if (r.Status === 'Infeasible' || r.Status === 'Primal infeasible or unbounded') return { estado: 'infactible' };
    if (r.Status === 'Optimal' || (r.Status === 'Time limit reached' && Number.isFinite(r.ObjectiveValue))) {
      const cols = r.Columns as Record<string, { Primal: number }>;
      return { estado: 'ok', vars, elegidas: Object.keys(vars).filter((c) => vars[c]!.tipo !== 'n' && cols[c]!.Primal > 0.5) };
    }
    if (r.Status !== 'Time limit reached') return { estado: 'error', detalle: `el optimizador terminó con estado '${r.Status}'` };
  }
  return { estado: 'error', detalle: `sin solución en ${LIMITE_REINTENTO} s` };
}

export async function generarSemana(e: EntradaGenerador, opciones: { limiteSegundos?: number } = {}): Promise<Resultado> {
  const { cat, huecos } = e;
  if (e.personas.length === 0 || huecos.every((h) => h.comensales.length === 0)) {
    return { ok: true, comidas: [], compra: [], euros: 0, costeIncompleto: false, avisos: [] };
  }
  // Aquí irá la comprobación previa de pocas recetas (Task 8).
  const s = await resolver(e, opciones.limiteSegundos ?? 1.5);
  if (s.estado === 'infactible') return { ok: false, motivo: 'error', detalle: 'sin solución' }; // Task 8: explicar el presupuesto
  if (s.estado === 'error') return { ok: false, motivo: 'error', detalle: s.detalle };

  const recetas = new Map(cat.recetas.map((r) => [r.id, r]));
  const personas = new Map(e.personas.map((p) => [p.id, p]));
  const comensales = (receta: string, hs: number[]) => hs.flatMap((i) => huecos[i]!.comensales).map((id) => {
    const p = personas.get(id)!; // construirModelo ya comprobó que existen
    const v = varianteParaPersona(recetas.get(receta)!, p, cat)!; // candidata: apta para todos
    return { persona: id, variante: v === 'base' ? 'base' : v.id, racion: p.racion };
  });
  const comidas: ComidaPlan[] = [];
  for (const c of s.elegidas) {
    const v = s.vars[c]!;
    if (v.tipo === 'x') {
      comidas.push({ dia: huecos[v.hueco]!.dia, franja: huecos[v.hueco]!.franja, receta: v.receta, comensales: comensales(v.receta, [v.hueco]) });
    } else if (v.tipo === 'd') {
      const h1 = huecos[v.h1]!, h2 = huecos[v.h2]!;
      // La comida cocinada lleva las raciones de ambos huecos, para que `necesidades` compre las sobras.
      comidas.push({ dia: h1.dia, franja: h1.franja, receta: v.receta, comensales: comensales(v.receta, [v.h1, v.h2]) });
      comidas.push({ dia: h2.dia, franja: h2.franja, receta: v.receta, comensales: comensales(v.receta, [v.h2]),
        sobrasDe: { dia: h1.dia, franja: h1.franja } });
    }
  }
  comidas.sort((a, b) => a.dia - b.dia || ORDEN_FRANJA[a.franja] - ORDEN_FRANJA[b.franja]);

  // La compra se recalcula con las necesidades reales; las `n` del optimizador no se muestran.
  const ingredientes = new Map(cat.ingredientes.map((i) => [i.id, i]));
  const compra = Object.entries(necesidades(comidas, cat, e.despensa)).map(([ing, cant]) => {
    const os = [...new Map(e.cadenas.flatMap((c) => ofertas(ing, c, cat, e.lector, e.usuario, e.hoy))
      .map((o) => [o.producto, o] as const)).values()];
    return elegirEnvases(ing, cant, os);
  }).sort((a, b) => {
    const ia = ingredientes.get(a.ingrediente)!, ib = ingredientes.get(b.ingrediente)!;
    return ia.seccion.localeCompare(ib.seccion, 'es') || ia.nombre.localeCompare(ib.nombre, 'es');
  });

  const avisos = [
    ...e.personas.flatMap((p) => p.dietas.flatMap((d) => REGLAS_DIETA[d].avisos)),
    'Precios orientativos: revisa en tienda.',
    ...(compra.some((c) => c.envases.some((x) => x.oferta.antiguo)) ? ['Algunos precios tienen más de 21 días.'] : []),
    ...compra.filter((c) => c.sinPrecio).map((c) => `Sin precio para ${ingredientes.get(c.ingrediente)!.nombre}: no está incluido en el total.`),
    ...huecos.flatMap((h) => (h.fijada && h.comensales.length > 0
      && !comidas.some((c) => c.dia === h.dia && c.franja === h.franja && c.receta === h.fijada)
      ? [`No hemos podido poner ${recetas.get(h.fijada)?.nombre ?? h.fijada} el ${DIAS[h.dia]} (${h.franja}): no es apta para todos los comensales.`]
      : [])),
    ...huecos.flatMap((h) => (h.comensales.length > 0 && !comidas.some((c) => c.dia === h.dia && c.franja === h.franja)
      ? [`No hay ninguna receta posible para el ${DIAS[h.dia]} (${h.franja}) con estos comensales y tiempo.`]
      : [])),
  ];
  return { ok: true, comidas, compra, ...totalCompra(compra), avisos: [...new Set(avisos)] };
}
