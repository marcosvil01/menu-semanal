import { ingredientesDeReceta } from './alergenos';
import { seCompra } from './cantidades';
import { penalizacionEvitar, varianteParaPersona } from './dietas';
import { ofertasEnCadenas, type Oferta } from './precios';
import type { Cadena, Catalogo, CategoriaPlato, Franja, Hueco, Persona, PrecioLector, PrecioUsuario, Receta } from './types';

export interface EntradaGenerador {
  cat: Catalogo; personas: Persona[]; huecos: Hueco[]; cadenas: Cadena[]; presupuesto: number | null;
  despensa: Record<string, number>; caducaPronto: string[]; mes: number;
  lector: PrecioLector[]; usuario: PrecioUsuario[]; hoy: string;
}

/** Columna del LP → qué significa. `hueco`, `h1`, `h2` son posiciones en `e.huecos`. */
export type MapaVars = Record<string,
  | { tipo: 'x'; receta: string; hueco: number }
  | { tipo: 'd'; receta: string; h1: number; h2: number }
  | { tipo: 'n'; oferta: Oferta }>;

const PESO_FRECUENCIA = 3, PESO_VARIEDAD = 1.5, PESO_EVITAR = 2, BONO_TEMPORADA = 0.5, BONO_CADUCA = 1;
const PESO_PRESUPUESTO = 100; // por cada euro por encima del presupuesto (holgura sp)
export const PENALIZACION_SIN_PRECIO = 3; // € por receta (x o d) que usa un ingrediente sin precio
const USOS_DESAYUNO = 3; // el desayuno se repite en la semana
const PESO_HUECO_VACIO = 1000; // un hueco sin receta solo si no queda otra

/** Veces que una receta puede cocinarse en la semana en una franja; comida y cena comparten el límite. */
export const usosMaximos = (franja: Franja) => (franja === 'desayuno' ? USOS_DESAYUNO : 1);
/** Grupo de usos de una receta en una franja: los desayunos por un lado, comidas y cenas juntas. */
export const claveUsos = (receta: string, franja: Franja) => `${franja === 'cena' ? 'comida' : franja}\n${receta}`;

// [categoría, mínimo, máximo] por semana de 14 comidas+cenas.
const FRECUENCIAS: [CategoriaPlato, number, number][] = [['legumbre', 2, 4], ['pescado', 2, 3]];

type Terminos = Map<string, number>; // columna → coeficiente

const suma = (t: Terminos, col: string, c: number) => t.set(col, (t.get(col) ?? 0) + c);
const num = (n: number) => String(Math.round(n * 1e4) / 1e4); // ≥ 1e-4 y < 1e21: nunca sale en exponencial

// Expresión LP sin coeficientes nulos, partida en líneas cortas; '' si no queda ningún término.
function expresion(t: Terminos): string {
  return enLineas([...t].filter(([, c]) => Math.round(c * 1e4) !== 0)
    .map(([col, c]) => `${c < 0 ? '-' : '+'} ${num(Math.abs(c))} ${col}`));
}

function enLineas(partes: string[]): string {
  const lineas: string[] = [];
  for (let i = 0; i < partes.length; i += 10) lineas.push(partes.slice(i, i + 10).join(' '));
  return lineas.join('\n   ');
}

// Personas que comen en un hueco; un id desconocido es un error de datos.
function personasDe(h: Hueco, porId: Map<string, Persona>): Persona[] {
  return h.comensales.map((id) => {
    const p = porId.get(id);
    if (!p) throw new Error(`hueco del día ${h.dia} (${h.franja}): el comensal '${id}' no existe`);
    return p;
  });
}

/** Coste de una ración de receta con el euro/unidad más barato de cada ingrediente (PENALIZACION_SIN_PRECIO si no tiene precio). Con memoria. */
export function costeRacionDe(e: EntradaGenerador): (r: Receta) => number {
  const euroPorUnidad = new Map<string, number>();
  const coste = new Map<string, number>();
  return (r) => {
    if (!coste.has(r.id)) {
      coste.set(r.id, r.ingredientes.reduce((s, l) => {
        if (!euroPorUnidad.has(l.ingrediente)) {
          const os = ofertasEnCadenas(l.ingrediente, e.cadenas, e.cat, e.lector, e.usuario, e.hoy).filter((o) => o.cantidad > 0);
          euroPorUnidad.set(l.ingrediente, os.length ? Math.min(...os.map((o) => o.euros / o.cantidad)) : NaN);
        }
        const u = euroPorUnidad.get(l.ingrediente)!;
        return s + (Number.isNaN(u) ? PENALIZACION_SIN_PRECIO : l.cantidadPorRacion * u);
      }, 0));
    }
    return coste.get(r.id)!;
  };
}

/** Coste de una ración con el euro/unidad más barato de cada ingrediente, o null si algún ingrediente no opcional no tiene oferta (sin penalizaciones). Con memoria. */
export function costeRacionCompleto(e: EntradaGenerador): (r: Receta) => number | null {
  const euroPorUnidad = new Map<string, number>();
  const coste = new Map<string, number | null>();
  return (r) => {
    if (!coste.has(r.id)) {
      let total: number | null = 0;
      for (const l of r.ingredientes) {
        if (!euroPorUnidad.has(l.ingrediente)) {
          const os = ofertasEnCadenas(l.ingrediente, e.cadenas, e.cat, e.lector, e.usuario, e.hoy).filter((o) => o.cantidad > 0);
          euroPorUnidad.set(l.ingrediente, os.length ? Math.min(...os.map((o) => o.euros / o.cantidad)) : NaN);
        }
        const u = euroPorUnidad.get(l.ingrediente)!;
        if (Number.isNaN(u)) { if (l.opcional) continue; total = null; break; }
        total += l.cantidadPorRacion * u;
      }
      coste.set(r.id, total);
    }
    return coste.get(r.id)!;
  };
}

const MAX_CANDIDATAS = 40, MIN_POR_CATEGORIA = 6;

// shortcut: con más de MAX_CANDIDATAS recetas posibles en un hueco entran la fijada, las MIN_POR_CATEGORIA más baratas de cada categoría
// y, hasta MAX_CANDIDATAS, las más baratas del resto (con muchas categorías se pasa de 40). No mira frecuencias ni gustos fuera de eso: súbelo si el menú pierde variedad.
function masBaratas(e: EntradaGenerador, rs: Receta[], fijada?: string): Receta[] {
  if (rs.length <= MAX_CANDIDATAS) return rs;
  const costeRacion = costeRacionDe(e);
  const orden = rs.map((r) => [r, costeRacion(r)] as const).sort((a, b) => a[1] - b[1] || a[0].id.localeCompare(b[0].id)).map(([r]) => r);
  const porCategoria = new Map<string, number>();
  const elegidas = new Set(orden.filter((r) => {
    const n = porCategoria.get(r.categoria) ?? 0;
    porCategoria.set(r.categoria, n + 1);
    return n < MIN_POR_CATEGORIA || r.id === fijada;
  }));
  for (const r of orden) if (elegidas.size < MAX_CANDIDATAS) elegidas.add(r);
  return orden.filter((r) => elegidas.has(r));
}

/** Recetas posibles en cada hueco: de su franja, caben en su tiempo y son aptas para todos sus comensales (las más baratas de cada categoría, si hay muchas). */
export function recetasCandidatas(e: EntradaGenerador): Receta[][] {
  const porId = new Map(e.personas.map((p) => [p.id, p]));
  const memo = new Map<string, Receta[]>(); // huecos iguales (franja, tiempo y comensales) comparten lista
  return e.huecos.map((h) => {
    const ps = personasDe(h, porId);
    const k = JSON.stringify([h.franja, h.tiempoMax, h.comensales, h.fijada]);
    if (ps.length === 0) return [];
    if (!memo.has(k)) memo.set(k, masBaratas(e, e.cat.recetas.filter((r) =>
      r.franjas.includes(h.franja) && r.tiempoMin <= h.tiempoMax && ps.every((p) => varianteParaPersona(r, p, e.cat) !== null)), h.fijada));
    return memo.get(k)!;
  });
}

/**
 * Modelo MILP de la semana en formato LP (para `highs`) y el mapa para traducir su solución.
 * `lp` permite huecos vacíos (u{i} = 1, muy caro); `lpSinVacios` es el mismo con los u a 0.
 */
export function construirModelo(e: EntradaGenerador): { lp: string; lpSinVacios: string; vars: MapaVars } {
  const { cat, huecos } = e;
  const porId = new Map(e.personas.map((p) => [p.id, p]));
  const comensales = (h: Hueco) => personasDe(h, porId);

  // Lo que aporta cada persona a una receta: ingrediente → cantidad, con su variante y ración; null si no puede comerla.
  const memo = new Map<string, Terminos | null>();
  const aporte = (r: Receta, p: Persona): Terminos | null => {
    const k = `${r.id}\n${p.id}`;
    if (!memo.has(k)) {
      const v = varianteParaPersona(r, p, cat);
      let m: Terminos | null = null;
      if (v !== null) {
        const ings = ingredientesDeReceta(r, cat, v === 'base' ? undefined : v);
        m = new Map();
        r.ingredientes.forEach((l, i) => suma(m!, ings[i]!.id, l.cantidadPorRacion * p.racion));
      }
      memo.set(k, m);
    }
    return memo.get(k)!;
  };

  const candidatas = recetasCandidatas(e);

  // Variables de receta: x (cocinar y comer en un hueco) y d (cocinar en h1 y comer las sobras en h2).
  const vars: MapaVars = {};
  const deReceta: { col: string; r: Receta; hs: number[] }[] = [];
  huecos.forEach((_, i) => candidatas[i]!.forEach((r) => {
    const col = `x${deReceta.length}`;
    vars[col] = { tipo: 'x', receta: r.id, hueco: i };
    deReceta.push({ col, r, hs: [i] });
  }));
  let nd = 0;
  huecos.forEach((h1, i) => huecos.forEach((h2, j) => {
    const dias = h2.dia - h1.dia;
    if (h1.franja !== h2.franja || (dias !== 1 && dias !== 2)) return;
    for (const r of candidatas[i]!) {
      if (!r.tanda || !candidatas[j]!.includes(r)) continue;
      const col = `d${nd++}`;
      vars[col] = { tipo: 'd', receta: r.id, h1: i, h2: j };
      deReceta.push({ col, r, hs: [i, j] });
    }
  }));

  const objetivo: Terminos = new Map();
  const filas: string[] = [];
  const fila = (nombre: string, t: Terminos, op: '=' | '<=' | '>=', rhs: number) => {
    const ex = expresion(t);
    if (ex) filas.push(` ${nombre}: ${ex} ${op} ${num(rhs)}`);
  };
  const grupo = (m: Map<string, Terminos>, k: string) => m.get(k) ?? m.set(k, new Map()).get(k)!;

  const porHueco = new Map<string, Terminos>(), usos = new Map<string, Terminos>(), frecuencia = new Map<string, Terminos>();
  const variedad = new Map<string, Terminos>(), demanda = new Map<string, Terminos>();
  const caduca = new Set(e.caducaPronto);
  const deTemporada = new Set(cat.ingredientes.filter((i) => i.temporada?.includes(e.mes)).map((i) => i.id));

  for (const { col, r, hs } of deReceta) {
    const ps = hs.flatMap((i) => comensales(huecos[i]!));
    const franja = huecos[hs[0]!]!.franja; // una tanda une dos huecos de la misma franja
    for (const i of hs) {
      suma(grupo(porHueco, String(i)), col, 1);
      if (r.categoria !== 'desayuno') suma(grupo(variedad, `${huecos[i]!.dia}_${r.categoria}`), col, 1);
    }
    // Desayuno: cuenta cada hueco (una tanda, 2). Comida y cena: cuenta cada vez que se cocina (una tanda, 1).
    suma(grupo(usos, claveUsos(r.id, franja)), col, franja === 'desayuno' ? hs.length : 1);
    // x cuenta 1 y d cuenta 2: una por cada comida o cena que cubre.
    suma(grupo(frecuencia, r.categoria), col, hs.filter((i) => huecos[i]!.franja !== 'desayuno').length);
    for (const p of ps) for (const [ing, c] of aporte(r, p)!) suma(grupo(demanda, ing), col, c);
    suma(objetivo, col,
      PESO_EVITAR * ps.reduce((s, p) => s + penalizacionEvitar(r, p, cat), 0)
      - BONO_TEMPORADA * r.ingredientes.filter((l) => deTemporada.has(l.ingrediente)).length
      - BONO_CADUCA * (r.ingredientes.some((l) => caduca.has(l.ingrediente)) ? 1 : 0));
  }

  // Cada hueco con comensales, cubierto una vez; si no quedan recetas distintas, u (muy cara) lo deja vacío y se avisa.
  for (const [i, t] of porHueco) {
    fila(`hueco${i}`, t.set(`u${i}`, 1), '=', 1);
    suma(objetivo, `u${i}`, PESO_HUECO_VACIO);
  }
  // Fijada: solo si es candidata (una receta no apta nunca se fuerza) y las fijadas anteriores no han gastado sus usos.
  const fijadas = new Map<string, number>();
  huecos.forEach((h, i) => {
    const col = Object.keys(vars).find((c) => { const v = vars[c]!; return v.tipo === 'x' && v.hueco === i && v.receta === h.fijada; });
    if (!col) return;
    const k = claveUsos(h.fijada!, h.franja), n = fijadas.get(k) ?? 0;
    if (n >= usosMaximos(h.franja)) return; // se avisa al interpretar la solución
    fijadas.set(k, n + 1);
    fila(`fijada${i}`, new Map([[col, 1]]), '=', 1);
  });
  let nu = 0;
  for (const [k, t] of usos) fila(`usos${nu++}`, t, '<=', usosMaximos(k.split('\n')[0] as Franja));

  // Compra: lo comprado cubre lo necesario menos la despensa (mismas reglas que `necesidades`).
  const presupuesto: Terminos = new Map();
  const basicos = new Set(cat.ingredientes.filter((i) => i.basico).map((i) => i.id));
  let nn = 0, nc = 0;
  for (const [ing, dem] of demanda) {
    if (!seCompra(ing, basicos, e.despensa)) continue;
    // Sin repetidas: una oferta repetida solo añadiría simetría al MIP.
    const os = ofertasEnCadenas(ing, e.cadenas, cat, e.lector, e.usuario, e.hoy);
    if (os.length === 0) {
      // Sin precio no es gratis: cada receta que lo usa paga una penalización (salvo que haya algo en la despensa).
      if (!((e.despensa[ing] ?? 0) > 0)) for (const col of dem.keys()) suma(objetivo, col, PENALIZACION_SIN_PRECIO);
      continue; // se informa al interpretar la solución
    }
    const t: Terminos = new Map();
    for (const o of os) {
      const col = `n${nn++}`;
      vars[col] = { tipo: 'n', oferta: o };
      t.set(col, o.cantidad);
      suma(objetivo, col, o.euros);
      presupuesto.set(col, o.euros);
    }
    for (const [col, c] of dem) t.set(col, -c);
    fila(`compra${nc++}`, t, '>=', -(e.despensa[ing] ?? 0));
  }
  if (e.presupuesto !== null) {
    // Blando: pasarse se paga en el objetivo, así siempre hay solución y el generador puede explicar el mínimo.
    fila('presupuesto', presupuesto.set('sp', -1), '<=', e.presupuesto);
    suma(objetivo, 'sp', PESO_PRESUPUESTO);
  }

  // Holguras: continuas ≥ 0 (cota por defecto), penalizadas en el objetivo.
  let ns = 0;
  const holgura = (peso: number) => { const col = `s${ns++}`; suma(objetivo, col, peso); return col; };
  const comidasCenas = huecos.filter((h) => h.comensales.length > 0 && h.franja !== 'desayuno').length;
  if (comidasCenas > 0) {
    const k = comidasCenas / 14;
    for (const [categoria, min, max] of FRECUENCIAS) {
      const t = frecuencia.get(categoria) ?? new Map();
      fila(`min_${categoria}`, new Map([...t, [holgura(PESO_FRECUENCIA), 1]]), '>=', Math.round(min * k));
      fila(`max_${categoria}`, new Map([...t, [holgura(PESO_FRECUENCIA), -1]]), '<=', Math.round(max * k));
    }
  }
  let nv = 0;
  for (const t of variedad.values()) {
    if (t.size > 1) fila(`variedad${nv++}`, new Map([...t, [holgura(PESO_VARIEDAD), -1]]), '<=', 1);
  }

  // Una sección sin columnas se omite entera, cabecera incluida.
  const seccion = (titulo: string, tipos: string[]) => {
    const cols = Object.keys(vars).filter((c) => tipos.includes(vars[c]!.tipo));
    return cols.length ? [titulo, ` ${enLineas(cols)}`] : [];
  };
  const conCotas = (cotas: string[]) => [
    'Minimize', ` obj: ${expresion(objetivo)}`, 'Subject To', ...filas, ...(cotas.length ? ['Bounds', ...cotas] : []),
    ...seccion('Binary', ['x', 'd']), ...seccion('Generals', ['n']), 'End', '',
  ].join('\n');
  // El mismo modelo con todos los u fijados a 0: con poco tiempo, highs encuentra antes así una semana completa.
  return { lp: conCotas([]), lpSinVacios: conCotas([...porHueco.keys()].map((i) => ` u${i} = 0`)), vars };
}
