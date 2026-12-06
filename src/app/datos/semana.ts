import { costeRacionCompleto, type Catalogo, type ComidaPlan, type Receta } from '../../core';
import { DIAS, euros, FRANJA_NOMBRE } from '../textos';
import { clavesDeTandas } from './alternativas';
import { cadenasDe, entradaDesdeEstado, hayPreciosReales } from './entrada';
import type { Ajustes, Clave, EstadoApp, SemanaGuardada } from './estado';
import { claveDe } from './receta';
import { minuscula, num } from './texto';

/** Coste de una ración con el euro/unidad más barato de cada ingrediente, o null si falta algún precio (nunca se rellena con penalizaciones). Usa los súpers con los que se hizo la semana. */
export const costeRacionDeSemana = (e: EstadoApp, cat: Catalogo, hoy: string) =>
  costeRacionCompleto(entradaDesdeEstado(e, cat, hoy, e.semana?.cadenas ?? cadenasDe(e.ajustes)));

/** Un coste con su etiqueta: sin precios reales (del lector o tuyos) la cifra es orientativa. */
export const textoCoste = (e: EstadoApp, valor: number): string => (hayPreciosReales(e) ? euros(valor) : `${euros(valor)} (orientativo)`);

/** ¿El total de la semana guardada es orientativo? Si alguna de sus ofertas es estimada u orientativa, o si no tiene ninguna (todo sin precio). */
export const totalOrientativo = (semana: SemanaGuardada): boolean => {
  const ofertas = semana.resultado.compra.flatMap((c) => c.envases.map((e) => e.oferta));
  return ofertas.length === 0 || ofertas.some((o) => o.fuente === 'orientativo' || o.fuente === 'estimado');
};

/** Raciones que se cocinan en una comida: la suma de las de sus comensales. */
export const racionesDe = (c: ComidaPlan): number => c.comensales.reduce((s, m) => s + m.racion, 0);

/** Por qué está este plato: lo que se puede afirmar con los datos (precio, temporada, despensa, sobras). */
export function porQue(comida: ComidaPlan, e: EstadoApp, cat: Catalogo, hoy: string, costeRacion: (r: Receta) => number | null = costeRacionDeSemana(e, cat, hoy)): string[] {
  const receta = cat.recetas.find((r) => r.id === comida.receta);
  const frases: string[] = [];
  if (receta) {
    const coste = comida.sobrasDe ? null : costeRacion(receta); // lo de las sobras ya se pagó al cocinar
    if (coste !== null) frases.push(`Cuesta ${textoCoste(e, coste)} por ración`);
    const ingredientes = new Map(cat.ingredientes.map((i) => [i.id, i]));
    const mes = Number(hoy.slice(5, 7));
    const nombres = (ok: (id: string) => boolean) => [...new Set(receta.ingredientes.map((l) => l.ingrediente).filter(ok))].map((id) => ingredientes.get(id)?.nombre ?? id);
    const deTemporada = nombres((id) => ingredientes.get(id)?.temporada?.includes(mes) === true);
    if (deTemporada.length > 0) frases.push(`De temporada: ${deTemporada.join(', ')}`);
    const despensa = e.semana?.despensaAlGenerar ?? e.despensa; // la de cuando se generó; las semanas de antes no la guardaron
    const deDespensa = nombres((id) => (despensa[id] ?? 0) > 0);
    if (deDespensa.length > 0) frases.push(`Aprovecha de tu despensa: ${deDespensa.join(', ')}`);
  }
  if (comida.sobrasDe) frases.push(`Sobras del ${minuscula(DIAS[comida.sobrasDe.dia] ?? '')}`);
  return frases;
}

export type PuedeMover = { ok: true } | { ok: false; motivo: string };

/** ¿Se puede llevar la comida de `desde` a `hasta` (intercambiándola con la que haya allí)? Las dos tienen que encajar en su nuevo hueco. */
export function puedeMover(semana: SemanaGuardada, cat: Catalogo, ajustes: Ajustes, desde: Clave, hasta: Clave): PuedeMover {
  const comidas = semana.resultado.comidas;
  const a = comidas.find((c) => claveDe(c) === desde);
  if (!a || desde === hasta) return { ok: false, motivo: 'Elige otro hueco.' };
  const b = comidas.find((c) => claveDe(c) === hasta);
  const tandas = clavesDeTandas(comidas);
  if (tandas.has(desde) || tandas.has(hasta)) return { ok: false, motivo: 'Las comidas de una tanda no se pueden mover.' };

  const destino = (c: ComidaPlan, dia: number, franja: ComidaPlan['franja']): string | null => {
    const receta = cat.recetas.find((r) => r.id === c.receta);
    if (!receta) return 'Esa receta ya no está en el catálogo.';
    if (!receta.franjas.includes(franja)) return `${receta.nombre} no es para ${FRANJA_NOMBRE[franja].toLowerCase()}.`;
    const max = dia < 5 ? ajustes.tiempoEntreSemana : ajustes.tiempoFinde;
    if (receta.tiempoMin > max) return `${receta.nombre} tarda ${receta.tiempoMin} min y ese día tienes ${max}.`;
    return null;
  };
  const [dia, franja] = hasta.split('-') as [string, ComidaPlan['franja']];
  const [diaA, franjaA] = desde.split('-') as [string, ComidaPlan['franja']];
  const motivo = destino(a, Number(dia), franja) ?? (b ? destino(b, Number(diaA), franjaA) : null);
  if (motivo) return { ok: false, motivo };
  if (semana.fuera.includes(hasta)) return { ok: false, motivo: 'Ese hueco está marcado como fuera de casa.' };
  if (!ajustes.comidas[franja]?.[Number(dia)]) return { ok: false, motivo: 'Ese hueco no se planifica.' };
  return { ok: true };
}

const ORDEN_FRANJA: Record<ComidaPlan['franja'], number> = { desayuno: 0, comida: 1, cena: 2 };
const porFecha = (a: ComidaPlan, b: ComidaPlan) => a.dia - b.dia || ORDEN_FRANJA[a.franja] - ORDEN_FRANJA[b.franja];

/** Intercambia la comida de `desde` con la de `hasta` (o la lleva a un hueco vacío). Mismas recetas y comensales: la compra y el coste no cambian. Las fijadas se mueven con su comida. */
export function mover(semana: SemanaGuardada, desde: Clave, hasta: Clave): SemanaGuardada {
  const [dia, franja] = hasta.split('-') as [string, ComidaPlan['franja']];
  const [diaA, franjaA] = desde.split('-') as [string, ComidaPlan['franja']];
  const lugar = (c: ComidaPlan): Pick<ComidaPlan, 'dia' | 'franja'> => {
    const k = claveDe(c);
    return k === desde ? { dia: Number(dia), franja } : k === hasta ? { dia: Number(diaA), franja: franjaA } : c;
  };
  const fijadas = { ...semana.fijadas };
  delete fijadas[desde];
  delete fijadas[hasta];
  if (semana.fijadas[desde] !== undefined) fijadas[hasta] = semana.fijadas[desde];
  if (semana.fijadas[hasta] !== undefined) fijadas[desde] = semana.fijadas[hasta];
  return {
    ...semana, fijadas,
    resultado: { ...semana.resultado, comidas: semana.resultado.comidas.map((c) => ({ ...c, ...lugar(c) })).sort(porFecha) },
  };
}

/** "1 ración", "2 raciones", "1,5 raciones". */
export const textoRaciones = (n: number): string => `${num(n)} ${n === 1 ? 'ración' : 'raciones'}`;
