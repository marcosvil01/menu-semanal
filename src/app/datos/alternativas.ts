import type { Catalogo, Receta } from '../../core';
import { costeRacionDe, recetasCandidatas } from '../../core/modelo';
import { cadenasDe, entradaDesdeEstado, huecosDeAjustes } from './entrada';
import type { Clave, EstadoApp } from './estado';

/** Recetas posibles en el hueco (sin la fijada de ese hueco), sin las que ya salen en la semana, de la más barata por ración a la más cara. */
export function alternativas(e: EstadoApp, cat: Catalogo, hoy: string, clave: Clave, max = 3): Receta[] {
  const fijadas = { ...e.semana?.fijadas };
  delete fijadas[clave];
  const entrada = { ...entradaDesdeEstado(e, cat, hoy, cadenasDe(e.ajustes)), huecos: huecosDeAjustes(e.ajustes, e.personas, fijadas) };
  const i = entrada.huecos.findIndex((h) => `${h.dia}-${h.franja}` === clave);
  if (i < 0) return [];
  const usadas = new Set(e.semana?.resultado.comidas.map((c) => c.receta));
  const coste = costeRacionDe(entrada);
  return recetasCandidatas(entrada)[i]!
    .filter((r) => !usadas.has(r.id))
    .sort((a, b) => coste(a) - coste(b) || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, max);
}
