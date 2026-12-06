import type { Cadena, Catalogo, EntradaGenerador, Franja, Hueco, Persona } from '../../core';
import type { Ajustes, Clave, EstadoApp } from './estado';

const DIA_MS = 86_400_000;
const FRANJAS: readonly Franja[] = ['desayuno', 'comida', 'cena'];
const DIAS = [0, 1, 2, 3, 4, 5, 6] as const;

/** Lunes de la semana de `hoy` (yyyy-mm-dd), en UTC como el núcleo. */
export function lunesDe(hoy: string): string {
  const t = Date.parse(hoy);
  return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DIA_MS).toISOString().slice(0, 10);
}

/** Huecos que se planifican; los de `fuera` (se comen fuera de casa) se saltan. */
export function huecosDeAjustes(a: Ajustes, personas: Persona[], fijadas: Partial<Record<Clave, string>>, fuera: readonly Clave[] = []): Hueco[] {
  const ids = personas.map((p) => p.id);
  return DIAS.flatMap((dia) => FRANJAS.filter((franja) => a.comidas[franja][dia] && !fuera.includes(`${dia}-${franja}`)).map((franja): Hueco => {
    const hueco: Hueco = { dia, franja, comensales: [...ids], tiempoMax: dia < 5 ? a.tiempoEntreSemana : a.tiempoFinde };
    const fijada = fijadas[`${dia}-${franja}`];
    if (fijada !== undefined) hueco.fijada = fijada;
    return hueco;
  }));
}

export function entradaDesdeEstado(e: EstadoApp, cat: Catalogo, hoy: string, cadenas: Cadena[]): EntradaGenerador {
  return {
    cat, personas: e.personas, huecos: huecosDeAjustes(e.ajustes, e.personas, e.semana?.fijadas ?? {}, e.semana?.fuera ?? []), cadenas,
    presupuesto: e.ajustes.presupuesto, despensa: e.despensa, caducaPronto: e.caducaPronto.filter((id) => (e.despensa[id] ?? 0) > 0), mes: Number(hoy.slice(5, 7)),
    lector: e.preciosPersonales, usuario: e.preciosUsuario, hoy,
  };
}

export const hayPreciosReales = (e: EstadoApp): boolean => e.preciosPersonales.length > 0 || e.preciosUsuario.length > 0;

/** Súpers con los que se genera: el primero, o los dos primeros en modo `hasta2`. */
export const cadenasDe = (a: Ajustes): Cadena[] => (a.modoSupers === 'uno' ? [a.cadenas[0]!] : a.cadenas.slice(0, 2));
