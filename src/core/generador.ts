import loadHighs from 'highs';
import { necesidades, type ComidaPlan } from './cantidades';
import { REGLAS_DIETA, varianteParaPersona } from './dietas';
import { elegirEnvases, totalCompra, type Compra } from './envases';
import { construirModelo, PENALIZACION_SIN_PRECIO, recetasCandidatas, usosMaximos, type EntradaGenerador, type MapaVars } from './modelo';
import { ofertasEnCadenas } from './precios';
import type { Franja, Receta } from './types';
import { validarPlan } from './validador';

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
async function resolver({ lp, vars }: { lp: string; vars: MapaVars }, limiteSegundos: number): Promise<Solucion> {
  const highs = await highsListo;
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

const ofertasDe = (e: EntradaGenerador, ing: string) => ofertasEnCadenas(ing, e.cadenas, e.cat, e.lector, e.usuario, e.hoy);

// Quién come en una comida y con qué variante; la receta es candidata, así que es apta para todos.
function comensalesDe(e: EntradaGenerador, r: Receta, hs: number[]) {
  return hs.flatMap((i) => e.huecos[i]!.comensales).map((id) => {
    const p = e.personas.find((x) => x.id === id)!; // recetasCandidatas ya comprobó que existen
    const v = varianteParaPersona(r, p, e.cat)!;
    return { persona: id, variante: v === 'base' ? 'base' : v.id, racion: p.racion };
  });
}

const porFecha = (a: ComidaPlan, b: ComidaPlan) => a.dia - b.dia || ORDEN_FRANJA[a.franja] - ORDEN_FRANJA[b.franja];

/**
 * ¿Hay recetas para llenar cada franja? Cada candidata da hasta 3 desayunos, 2 huecos si es de tanda o 1.
 * Solo cuentan los huecos con comensales y alguna receta posible (los demás se avisan aparte).
 * Comida y cena comparten recetas (no se repiten en la semana), así que también se comprueban juntas.
 */
export function comprobarRecetasSuficientes(e: EntradaGenerador): { franja: Franja; disponibles: number; necesarias: number } | null {
  const candidatas = recetasCandidatas(e);
  const falta = (franjas: Franja[]) => {
    const hs = e.huecos.flatMap((h, i) => (franjas.includes(h.franja) && candidatas[i]!.length > 0 ? [i] : []));
    const recetas = new Set(hs.flatMap((i) => candidatas[i]!));
    const capacidad = [...recetas].reduce((s, r) => s + Math.max(usosMaximos(r), r.tanda ? 2 : 1), 0);
    if (capacidad >= hs.length) return null;
    // En la comprobación conjunta, la franja que más huecos tiene es la que habría que ampliar.
    const cuantos = (f: Franja) => hs.filter((i) => e.huecos[i]!.franja === f).length;
    return { franja: franjas.reduce((m, f) => (cuantos(f) > cuantos(m) ? f : m)), disponibles: recetas.size, necesarias: hs.length };
  };
  for (const franjas of [['desayuno'], ['comida'], ['cena'], ['comida', 'cena']] as Franja[][]) {
    const r = falta(franjas);
    if (r) return r;
  }
  return null;
}

/** Método simple si `highs` falla: en cada hueco, la candidata libre más barata por ración (las fijadas aptas, primero). */
export function respaldoVoraz(e: EntradaGenerador): ComidaPlan[] {
  const candidatas = recetasCandidatas(e);
  const coste = new Map<string, number>();
  const costeRacion = (r: Receta) => {
    if (!coste.has(r.id)) {
      coste.set(r.id, r.ingredientes.reduce((s, l) => {
        const os = ofertasDe(e, l.ingrediente).filter((o) => o.cantidad > 0);
        return s + (os.length ? l.cantidadPorRacion * Math.min(...os.map((o) => o.euros / o.cantidad)) : PENALIZACION_SIN_PRECIO);
      }, 0));
    }
    return coste.get(r.id)!;
  };
  const usos = new Map<string, number>();
  const elegida = new Map<number, Receta>();
  const libre = (r: Receta) => (usos.get(r.id) ?? 0) < usosMaximos(r);
  const poner = (i: number, r: Receta) => { elegida.set(i, r); usos.set(r.id, (usos.get(r.id) ?? 0) + 1); };
  e.huecos.forEach((h, i) => {
    const r = candidatas[i]!.find((x) => x.id === h.fijada);
    if (r && libre(r)) poner(i, r);
  });
  e.huecos.forEach((_, i) => {
    if (elegida.has(i)) return;
    const r = candidatas[i]!.filter(libre).reduce<Receta | undefined>((a, x) => (!a || costeRacion(x) < costeRacion(a) ? x : a), undefined);
    if (r) poner(i, r);
  });
  return [...elegida].map(([i, r]): ComidaPlan => ({ dia: e.huecos[i]!.dia, franja: e.huecos[i]!.franja, receta: r.id,
    comensales: comensalesDe(e, r, [i]) })).sort(porFecha);
}

// Traduce las columnas elegidas por el optimizador a comidas.
function comidasDeSolucion(e: EntradaGenerador, s: Extract<Solucion, { estado: 'ok' }>): ComidaPlan[] {
  const { huecos } = e;
  const recetas = new Map(e.cat.recetas.map((r) => [r.id, r]));
  const comidas: ComidaPlan[] = [];
  for (const c of s.elegidas) {
    const v = s.vars[c]!;
    if (v.tipo === 'x') {
      comidas.push({ dia: huecos[v.hueco]!.dia, franja: huecos[v.hueco]!.franja, receta: v.receta,
        comensales: comensalesDe(e, recetas.get(v.receta)!, [v.hueco]) });
    } else if (v.tipo === 'd') {
      const h1 = huecos[v.h1]!, h2 = huecos[v.h2]!, r = recetas.get(v.receta)!;
      // La comida cocinada lleva las raciones de ambos huecos, para que `necesidades` compre las sobras.
      comidas.push({ dia: h1.dia, franja: h1.franja, receta: v.receta, comensales: comensalesDe(e, r, [v.h1, v.h2]) });
      comidas.push({ dia: h2.dia, franja: h2.franja, receta: v.receta, comensales: comensalesDe(e, r, [v.h2]),
        sobrasDe: { dia: h1.dia, franja: h1.franja } });
    }
  }
  return comidas.sort(porFecha);
}

export async function generarSemana(e: EntradaGenerador, opciones: { limiteSegundos?: number } = {}): Promise<Resultado> {
  const inicio = performance.now();
  const { cat, huecos } = e;
  if (e.personas.length === 0 || huecos.every((h) => h.comensales.length === 0)) {
    return { ok: true, comidas: [], compra: [], euros: 0, costeIncompleto: false, avisos: [] };
  }
  const pocas = comprobarRecetasSuficientes(e);
  if (pocas) return { ok: false, motivo: 'pocas_recetas', ...pocas };

  const modelo = construirModelo(e); // fuera del try: un error de datos no se esconde tras el método simple
  let s: Solucion | null;
  try {
    // El límite cuenta toda la generación: se descuenta lo ya gastado en preparar el modelo (como mucho, la mitad).
    const limite = opciones.limiteSegundos ?? 1.5;
    s = await resolver(modelo, Math.max(limite / 2, limite - (performance.now() - inicio) / 1000));
  } catch {
    s = null; // highs no carga o falla al resolver: método simple
  }
  // Con el presupuesto blando, infactible solo puede venir de huecos y fijadas que no encajan.
  if (s?.estado === 'infactible') return { ok: false, motivo: 'error', detalle: 'sin solución' };
  if (s?.estado === 'error') return { ok: false, motivo: 'error', detalle: s.detalle };
  const comidas = s ? comidasDeSolucion(e, s) : respaldoVoraz(e);

  // La compra se recalcula con las necesidades reales; las `n` del optimizador no se muestran.
  const ingredientes = new Map(cat.ingredientes.map((i) => [i.id, i]));
  const compra = Object.entries(necesidades(comidas, cat, e.despensa))
    .map(([ing, cant]) => elegirEnvases(ing, cant, ofertasDe(e, ing)))
    .sort((a, b) => {
      const ia = ingredientes.get(a.ingrediente)!, ib = ingredientes.get(b.ingrediente)!;
      return ia.seccion.localeCompare(ib.seccion, 'es') || ia.nombre.localeCompare(ib.nombre, 'es');
    });
  const { euros, costeIncompleto } = totalCompra(compra);
  // El modelo solo se pasa del presupuesto si no encuentra nada más barato: ese coste es el mínimo que damos.
  // Con el método simple (s === null), ese "minimo" es solo el coste del plan voraz.
  if (e.presupuesto !== null && euros > e.presupuesto) {
    return { ok: false, motivo: 'presupuesto', minimo: Math.ceil(euros * 100 - 1e-6) / 100 };
  }

  const recetas = new Map(cat.recetas.map((r) => [r.id, r]));
  const avisos = [
    ...(s ? [] : ['Menú calculado con el método simple.']),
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
  // Última red de seguridad: un comprobador independiente; si discrepa, no se entrega el menú.
  const errores = validarPlan(comidas, e.personas, cat);
  if (errores.length > 0) return { ok: false, motivo: 'error', detalle: errores.join('; ') };
  return { ok: true, comidas, compra, euros, costeIncompleto, avisos: [...new Set(avisos)] };
}
