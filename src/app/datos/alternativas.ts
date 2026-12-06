import type { Catalogo, ComidaPlan, Persona, Receta } from '../../core';
import { varianteParaPersona } from '../../core/dietas';
import { costeRacionDe, recetasCandidatas } from '../../core/modelo';
import { frasesAlergenos } from './alergenos';
import { cadenasDe, entradaDesdeEstado, huecosDeAjustes } from './entrada';
import type { Clave, EstadoApp, SemanaGuardada } from './estado';

/** Recetas posibles en el hueco (sin la fijada de ese hueco), sin las que ya salen en la semana, de la más barata por ración a la más cara. */
export function alternativas(e: EstadoApp, cat: Catalogo, hoy: string, clave: Clave, max = 3): Receta[] {
  const fijadas = { ...e.semana?.fijadas };
  delete fijadas[clave];
  const entrada = { ...entradaDesdeEstado(e, cat, hoy, cadenasDe(e.ajustes)), huecos: huecosDeAjustes(e.ajustes, e.personas, fijadas, e.semana?.fuera) };
  const i = entrada.huecos.findIndex((h) => `${h.dia}-${h.franja}` === clave);
  if (i < 0) return [];
  const usadas = new Set(e.semana?.resultado.comidas.map((c) => c.receta));
  const coste = costeRacionDe(entrada);
  return recetasCandidatas(entrada)[i]!
    .filter((r) => !usadas.has(r.id))
    .sort((a, b) => coste(a) - coste(b) || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, max);
}

/** Huecos que forman una tanda: el que cocina y el de sus sobras. Fijarlos desharía la tanda (el núcleo solo fuerza "cocinar y comer aquí"). */
export function clavesDeTandas(comidas: ComidaPlan[]): Set<Clave> {
  const claves = new Set<Clave>();
  for (const c of comidas) {
    if (!c.sobrasDe) continue;
    claves.add(`${c.dia}-${c.franja}` as Clave);
    claves.add(`${c.sobrasDe.dia}-${c.sobrasDe.franja}` as Clave);
  }
  return claves;
}

/** Fijadas al cambiar una comida: la elegida en su hueco y las demás comidas actuales, menos las de tandas (la otra mitad de una tanda sustituida queda libre). */
export function fijadasParaCambio(semana: SemanaGuardada, clave: Clave, recetaId: string): Partial<Record<Clave, string>> {
  const tandas = clavesDeTandas(semana.resultado.comidas);
  const fijadas: Partial<Record<Clave, string>> = {};
  for (const c of semana.resultado.comidas) {
    const k = `${c.dia}-${c.franja}` as Clave;
    if (!tandas.has(k)) fijadas[k] = c.receta;
  }
  fijadas[clave] = recetaId;
  return fijadas;
}

/** Fijadas al pasar un hueco a «fuera» (o al volver a planificarlo): todas las comidas sueltas menos la de ese hueco; la otra mitad de una tanda queda libre. */
export function fijadasParaFuera(semana: SemanaGuardada, clave: Clave): Partial<Record<Clave, string>> {
  const tandas = clavesDeTandas(semana.resultado.comidas);
  const fijadas: Partial<Record<Clave, string>> = {};
  for (const c of semana.resultado.comidas) {
    const k = `${c.dia}-${c.franja}` as Clave;
    if (k !== clave && !tandas.has(k)) fijadas[k] = c.receta;
  }
  return fijadas;
}

/** Alérgenos de una receta que aún no está en la semana: la comerían todas las personas, cada una con la variante que le vale (la base si no hay ninguna). */
export function frasesDeAlternativa(personas: Persona[], receta: Receta, cat: Catalogo): string[] {
  const comensales = personas.map((p) => {
    const v = varianteParaPersona(receta, p, cat);
    return { persona: p.id, variante: v === null || v === 'base' ? 'base' : v.id, racion: p.racion };
  });
  return frasesAlergenos({ dia: 0, franja: 'comida', receta: receta.id, comensales }, receta, cat);
}
